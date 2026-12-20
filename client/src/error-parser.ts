/**
 * Soroban JSON-RPC error parser for hook-hasp contracts.
 *
 * Decodes raw `HostError: Error(Contract, #N)` strings produced by Soroban
 * simulation and submission responses into structured diagnostics with
 * plain-English messages and 1-click recovery action hints.
 *
 * Error domains and their code ranges:
 *   - SmartAccount (stellar-accounts upstream): 3000–3999
 *   - LatchSmartAccount (this repo): 4000–4001
 *   - SessionPolicy: 1–5  (contract-local)
 *   - MultiTokenSpendingLimit: 1–12 (contract-local)
 *   - VaultError: 1–2 (contract-local)
 *   - VestingScheduleError: 1–5 (contract-local)
 *   - FeeAbstraction: upstream stellar-fee-abstraction codes
 */

export interface RecoveryAction {
  /** Button label shown in the toast UI. */
  label: string;
  /** Route or URL the button navigates to. */
  href: string;
}

export interface ParsedContractError {
  /** Numeric error code extracted from the raw error string. */
  code: number;
  /** High-level contract domain the error originates from. */
  domain: string;
  /** Symbolic name of the error variant. */
  name: string;
  /** Plain-English explanation suitable for display to a user. */
  message: string;
  /** Optional 1-click recovery action. Present when a concrete remediation exists. */
  recoveryAction?: RecoveryAction;
  /** The original unparsed error string, kept for diagnostics. */
  raw: string;
}

// ---------------------------------------------------------------------------
// Error catalogue
// ---------------------------------------------------------------------------

interface ErrorEntry {
  domain: string;
  name: string;
  message: string;
  recoveryAction?: RecoveryAction;
}

/**
 * Flat map of error code → entry. Codes that appear in multiple domains are
 * disambiguated at parse time by context (e.g. which contract produced the
 * error). For generic parsing without contract context we use the most common
 * / highest-severity match.
 */
const ERROR_CATALOGUE: Record<number, ErrorEntry> = {
  // ── SmartAccount errors (3000+) ─────────────────────────────────────────
  3001: {
    domain: "SmartAccount",
    name: "InvalidSignature",
    message: "The transaction signature is invalid or malformed.",
    recoveryAction: { label: "Re-sign Transaction", href: "/sign" },
  },
  3002: {
    domain: "SmartAccount",
    name: "PolicyViolation",
    message: "A policy attached to this context rule rejected the transaction.",
    recoveryAction: { label: "Review Policies", href: "/account/policies" },
  },
  3003: {
    domain: "SmartAccount",
    name: "ContextRuleNotFound",
    message: "No matching context rule was found for this transaction.",
    recoveryAction: { label: "Manage Context Rules", href: "/account/context-rules" },
  },
  3004: {
    domain: "SmartAccount",
    name: "SignerNotFound",
    message: "The signer used to authorize this transaction is not registered on the account.",
    recoveryAction: { label: "Add Signer", href: "/account/signers/add" },
  },
  3005: {
    domain: "SmartAccount",
    name: "ThresholdNotMet",
    message: "Not enough signers have approved this transaction to meet the required threshold.",
    recoveryAction: { label: "Collect More Signatures", href: "/sign/multisig" },
  },
  3006: {
    domain: "SmartAccount",
    name: "InvalidContext",
    message: "The authorization context is not valid for this operation.",
  },
  3007: {
    domain: "SmartAccount",
    name: "SessionRevoked",
    message: "The session key used to sign this transaction has been revoked or has expired.",
    recoveryAction: { label: "Mint New Session Key", href: "/account/sessions/new" },
  },
  3008: {
    domain: "SmartAccount",
    name: "SpendingLimitExceeded",
    message: "This transaction exceeds the spending limit set for this context rule.",
    recoveryAction: { label: "View Spending Limits", href: "/account/policies/spending-limits" },
  },
  3009: {
    domain: "SmartAccount",
    name: "AccountPaused",
    message: "This account has been paused. No transactions can be authorized until it is unpaused.",
    recoveryAction: { label: "Open Emergency Freeze Cockpit", href: "/account/emergency" },
  },
  3010: {
    domain: "SmartAccount",
    name: "InsufficientBudget",
    message: "The fee budget for this transaction is insufficient to cover the network fee.",
    recoveryAction: { label: "Switch to Direct XLM or Adjust Fee Cap", href: "/settings/fees" },
  },
  3011: {
    domain: "SmartAccount",
    name: "UnauthorizedUpgrade",
    message: "An upgrade was attempted without the required authorization.",
    recoveryAction: { label: "Review Upgrade Permissions", href: "/account/upgrade" },
  },
  3012: {
    domain: "SmartAccount",
    name: "MathOverflow",
    message: "An arithmetic overflow occurred inside the smart account contract.",
  },

  // ── LatchSmartAccount errors (4000+) ────────────────────────────────────
  4000: {
    domain: "LatchSmartAccount",
    name: "DeployedContractNotFound",
    message: "No satellite contract was found at the requested index.",
    recoveryAction: { label: "View Deployed Contracts", href: "/account/satellites" },
  },
  4001: {
    domain: "LatchSmartAccount",
    name: "MathOverflow",
    message: "The deployed-contract counter has overflowed. This account has reached its maximum number of satellite contracts.",
  },

  // ── FeeAbstraction errors ────────────────────────────────────────────────
  5001: {
    domain: "FeeAbstraction",
    name: "FeeTokenNotAllowed",
    message: "The token offered to pay the relayer fee is not on the allowlist.",
    recoveryAction: { label: "Switch to Direct XLM or Adjust Fee Cap", href: "/settings/fees" },
  },
  5002: {
    domain: "FeeAbstraction",
    name: "InvalidFeeBounds",
    message: "The fee amount is zero, negative, or exceeds the signed maximum fee cap.",
    recoveryAction: { label: "Adjust Fee Cap", href: "/settings/fees" },
  },
  5003: {
    domain: "FeeAbstraction",
    name: "Unauthorized",
    message: "The relayer submitting this transaction does not hold the required executor role.",
  },

  // ── TimelockVault errors ─────────────────────────────────────────────────
  6001: {
    domain: "TimelockVault",
    name: "StillLocked",
    message: "The timelock vault cannot be withdrawn from yet — the unlock ledger has not been reached.",
    recoveryAction: { label: "View Vault Status", href: "/satellites/vaults" },
  },
  6002: {
    domain: "TimelockVault",
    name: "InvalidUnlockLedger",
    message: "The unlock ledger must be in the future. Choose a ledger sequence greater than the current one.",
  },

  // ── VestingSchedule errors ───────────────────────────────────────────────
  7001: {
    domain: "VestingSchedule",
    name: "AlreadyInitialized",
    message: "This vesting schedule contract has already been initialized.",
  },
  7002: {
    domain: "VestingSchedule",
    name: "InvalidAmount",
    message: "The total vesting amount must be greater than zero.",
  },
  7003: {
    domain: "VestingSchedule",
    name: "InvalidLedgerRange",
    message: "The start ledger must be strictly before the end ledger.",
  },
  7004: {
    domain: "VestingSchedule",
    name: "InvalidCliffLedger",
    message: "The cliff ledger must fall between the start and end ledgers.",
  },
  7005: {
    domain: "VestingSchedule",
    name: "NotInitialized",
    message: "This vesting schedule contract has not been initialized yet.",
    recoveryAction: { label: "Deploy Vesting Schedule", href: "/satellites/vesting/new" },
  },
};

/**
 * Contract-local errors (codes 1–12) that appear across multiple policy and
 * template contracts. Parsed separately and surfaced with their domain when
 * the contract address is known. Without contract context, these are reported
 * under "ContractLocal".
 */
const CONTRACT_LOCAL_ERRORS: Record<number, ErrorEntry> = {
  1: {
    domain: "ContractLocal",
    name: "GenericError_1",
    message: "A contract-local error occurred (code 1). The contract may not be installed, or the operation is not allowed.",
  },
  2: {
    domain: "ContractLocal",
    name: "GenericError_2",
    message: "A contract-local error occurred (code 2). Check that the parameters are valid.",
  },
  3: {
    domain: "ContractLocal",
    name: "GenericError_3",
    message: "A contract-local error occurred (code 3). The resource may already exist.",
  },
  4: {
    domain: "ContractLocal",
    name: "GenericError_4",
    message: "A contract-local error occurred (code 4). The operation is not permitted.",
    recoveryAction: { label: "Review Account Policies", href: "/account/policies" },
  },
  5: {
    domain: "ContractLocal",
    name: "GenericError_5",
    message: "A contract-local error occurred (code 5). The resource may already be installed.",
  },
  6: {
    domain: "ContractLocal",
    name: "GenericError_6",
    message: "A contract-local error occurred (code 6). Transfer arguments could not be parsed.",
  },
  7: {
    domain: "ContractLocal",
    name: "GenericError_7",
    message: "A contract-local error occurred (code 7). Oracle price data may be stale.",
  },
  8: {
    domain: "ContractLocal",
    name: "SpendingLimitExceeded",
    message: "This transfer exceeds the rolling spending limit for this context rule.",
    recoveryAction: { label: "View Spending Limits", href: "/account/policies/spending-limits" },
  },
};

// ---------------------------------------------------------------------------
// Regex patterns
// ---------------------------------------------------------------------------

/** Matches `HostError: Error(Contract, #N)` and captures N. */
const HOST_ERROR_RE = /Error\(Contract,\s*#(\d+)\)/;

/** Matches bare `Error(Contract, #N)` without the HostError prefix. */
const BARE_CONTRACT_ERROR_RE = /Error\(Contract,\s*#(\d+)\)/;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parses a raw Soroban JSON-RPC error string into a structured diagnostic.
 *
 * Returns `null` when the string does not contain a recognisable
 * `Error(Contract, #N)` pattern (e.g. network errors, auth errors, or
 * unknown host errors should be handled upstream by the caller).
 *
 * @example
 * parseSorobanError("HostError: Error(Contract, #3007)")
 * // → { code: 3007, domain: "SmartAccount", name: "SessionRevoked", … }
 */
export function parseSorobanError(raw: string): ParsedContractError | null {
  const match = HOST_ERROR_RE.exec(raw) ?? BARE_CONTRACT_ERROR_RE.exec(raw);
  if (!match) return null;

  const code = parseInt(match[1], 10);
  const entry = lookupError(code);

  return {
    code,
    domain: entry.domain,
    name: entry.name,
    message: entry.message,
    recoveryAction: entry.recoveryAction,
    raw,
  };
}

/**
 * Looks up an error entry by code. Falls back to a generic "unknown" entry
 * when no entry is registered for the code.
 */
function lookupError(code: number): ErrorEntry {
  if (code in ERROR_CATALOGUE) return ERROR_CATALOGUE[code];
  if (code >= 1 && code <= 12 && code in CONTRACT_LOCAL_ERRORS) {
    return CONTRACT_LOCAL_ERRORS[code];
  }
  return {
    domain: "Unknown",
    name: `UnknownError_${code}`,
    message: `An unexpected contract error occurred (code ${code}). Please copy the technical diagnostics and report this to support.`,
  };
}

/**
 * Returns all registered error codes. Useful for rendering an error code
 * reference table in developer documentation or a support page.
 */
export function listKnownErrorCodes(): number[] {
  return Object.keys(ERROR_CATALOGUE).map(Number);
}
