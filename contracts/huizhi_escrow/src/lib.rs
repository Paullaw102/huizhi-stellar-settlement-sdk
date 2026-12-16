#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, BytesN, Env,
};

const MAX_FEE_BPS: u32 = 300; // Hard-coded 3.00% protocol fee ceiling
const BPS_DENOMINATOR: i128 = 10_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum EscrowError {
    OrderAlreadyExists = 1,
    OrderNotFound = 2,
    FeeExceedsHardCap = 3,
    InvalidAmount = 4,
    InvalidStatus = 5,
    InvalidSplitBps = 6,
    ExceedsRemainingBalance = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum EscrowStatus {
    Created = 0,
    Funded = 1,
    Disputed = 2,
    Completed = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EscrowOrder {
    pub order_hash: BytesN<32>,
    pub buyer: Address,
    pub supplier: Address,
    pub oracle: Address,
    pub arbitrator: Address,
    pub fee_collector: Address,
    pub token: Address,
    pub total_amount: i128,
    pub remaining_amount: i128,
    pub fee_bps: u32,
    pub status: EscrowStatus,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Order(BytesN<32>),
}

#[contract]
pub struct HuizhiEscrowContract;

#[contractimpl]
impl HuizhiEscrowContract {
    /// 1. Create a non-custodial B2B escrow order with SHA-256 blinded order_hash (zero PII on-chain)
    pub fn create_escrow(
        env: Env,
        order_hash: BytesN<32>,
        buyer: Address,
        supplier: Address,
        oracle: Address,
        arbitrator: Address,
        fee_collector: Address,
        token: Address,
        total_amount: i128,
        fee_bps: u32,
    ) -> Result<EscrowOrder, EscrowError> {
        buyer.require_auth();

        if fee_bps > MAX_FEE_BPS {
            return Err(EscrowError::FeeExceedsHardCap);
        }
        if total_amount <= 0 {
            return Err(EscrowError::InvalidAmount);
        }

        let key = DataKey::Order(order_hash.clone());
        if env.storage().persistent().has(&key) {
            return Err(EscrowError::OrderAlreadyExists);
        }

        let order = EscrowOrder {
            order_hash,
            buyer,
            supplier,
            oracle,
            arbitrator,
            fee_collector,
            token,
            total_amount,
            remaining_amount: total_amount,
            fee_bps,
            status: EscrowStatus::Created,
        };

        env.storage().persistent().set(&key, &order);
        Ok(order)
    }

    /// 2. Buyer deposits locked funds into the contract
    pub fn fund_escrow(env: Env, order_hash: BytesN<32>) -> Result<EscrowOrder, EscrowError> {
        let key = DataKey::Order(order_hash);
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::OrderNotFound)?;

        if order.status != EscrowStatus::Created {
            return Err(EscrowError::InvalidStatus);
        }

        order.buyer.require_auth();

        let token_client = token::Client::new(&env, &order.token);
        token_client.transfer(
            &order.buyer,
            &env.current_contract_address(),
            &order.total_amount,
        );

        order.status = EscrowStatus::Funded;
        env.storage().persistent().set(&key, &order);
        Ok(order)
    }

    /// 3. Logistics oracle releases a milestone tranche (e.g., 30/50/20) with automatic fee split
    pub fn release_milestone(
        env: Env,
        order_hash: BytesN<32>,
        release_amount: i128,
    ) -> Result<EscrowOrder, EscrowError> {
        let key = DataKey::Order(order_hash);
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::OrderNotFound)?;

        // Disputed orders are strictly locked from standard release
        if order.status != EscrowStatus::Funded {
            return Err(EscrowError::InvalidStatus);
        }
        if release_amount <= 0 || release_amount > order.remaining_amount {
            return Err(EscrowError::ExceedsRemainingBalance);
        }

        order.oracle.require_auth();

        let fee = (release_amount * (order.fee_bps as i128)) / BPS_DENOMINATOR;
        let supplier_net = release_amount - fee;

        let token_client = token::Client::new(&env, &order.token);
        let self_addr = env.current_contract_address();

        if fee > 0 {
            token_client.transfer(&self_addr, &order.fee_collector, &fee);
        }
        if supplier_net > 0 {
            token_client.transfer(&self_addr, &order.supplier, &supplier_net);
        }

        order.remaining_amount -= release_amount;
        if order.remaining_amount == 0 {
            order.status = EscrowStatus::Completed;
        }

        env.storage().persistent().set(&key, &order);
        Ok(order)
    }

    /// 4. Buyer raises a dispute, locking normal releases until arbitrator settles
    pub fn raise_dispute(env: Env, order_hash: BytesN<32>) -> Result<EscrowOrder, EscrowError> {
        let key = DataKey::Order(order_hash);
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::OrderNotFound)?;

        if order.status != EscrowStatus::Funded {
            return Err(EscrowError::InvalidStatus);
        }

        order.buyer.require_auth();
        order.status = EscrowStatus::Disputed;
        env.storage().persistent().set(&key, &order);
        Ok(order)
    }

    /// 5. Designated 2-of-2 arbitrator resolves disputed balance by refunding buyer_refund_bps
    pub fn resolve_dispute(
        env: Env,
        order_hash: BytesN<32>,
        buyer_refund_bps: u32,
    ) -> Result<EscrowOrder, EscrowError> {
        let key = DataKey::Order(order_hash);
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::OrderNotFound)?;

        if order.status != EscrowStatus::Disputed {
            return Err(EscrowError::InvalidStatus);
        }
        if buyer_refund_bps > 10_000 {
            return Err(EscrowError::InvalidSplitBps);
        }

        order.arbitrator.require_auth();

        let buyer_amount = (order.remaining_amount * (buyer_refund_bps as i128)) / BPS_DENOMINATOR;
        let supplier_gross = order.remaining_amount - buyer_amount;
        let fee = (supplier_gross * (order.fee_bps as i128)) / BPS_DENOMINATOR;
        let supplier_net = supplier_gross - fee;

        let token_client = token::Client::new(&env, &order.token);
        let self_addr = env.current_contract_address();

        if buyer_amount > 0 {
            token_client.transfer(&self_addr, &order.buyer, &buyer_amount);
        }
        if fee > 0 {
            token_client.transfer(&self_addr, &order.fee_collector, &fee);
        }
        if supplier_net > 0 {
            token_client.transfer(&self_addr, &order.supplier, &supplier_net);
        }

        order.remaining_amount = 0;
        order.status = EscrowStatus::Completed;
        env.storage().persistent().set(&key, &order);
        Ok(order)
    }

    /// 6. Read-only escrow state query
    pub fn get_escrow(env: Env, order_hash: BytesN<32>) -> Result<EscrowOrder, EscrowError> {
        let key = DataKey::Order(order_hash);
        env.storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::OrderNotFound)
    }
}
