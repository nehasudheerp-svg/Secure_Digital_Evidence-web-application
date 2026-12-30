"""Helper script to compile and deploy EvidenceStorage.sol to local Ganache.

Usage (from backend/):
    pip install py-solc-x web3 python-dotenv
    python scripts/deploy_contract.py

This script:
1. Installs solc 0.8.19 if needed via py-solc-x.
2. Compiles contracts/EvidenceStorage.sol.
3. Updates contracts/EvidenceStorage_abi.json with the compiled ABI.
4. Deploys the contract to GANACHE_RPC_URL using the first unlocked Ganache
   development account (or GANACHE_ACCOUNT_ADDRESS if set).
5. Prints the deployed CONTRACT_ADDRESS so you can add it to backend/.env.

NOTE: Uses Ganache unlocked development accounts for LOCAL academic testing only.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from config import get_settings  # noqa: E402


def main() -> None:
    try:
        from solcx import compile_standard, install_solc
    except ImportError:
        print("Error: py-solc-x is not installed. Run: pip install py-solc-x")
        sys.exit(1)

    try:
        from web3 import Web3
    except ImportError:
        print("Error: web3 is not installed. Run: pip install web3")
        sys.exit(1)

    settings = get_settings()
    sol_path = BASE_DIR / "contracts" / "EvidenceStorage.sol"
    abi_path = BASE_DIR / "contracts" / "EvidenceStorage_abi.json"

    if not sol_path.is_file():
        print(f"Error: Solidity file not found at {sol_path}")
        sys.exit(1)

    solc_version = "0.8.19"
    print(f"Ensuring solc {solc_version} is available...")
    install_solc(solc_version)

    source = sol_path.read_text(encoding="utf-8")
    compiled = compile_standard(
        {
            "language": "Solidity",
            "sources": {"EvidenceStorage.sol": {"content": source}},
            "settings": {
                "outputSelection": {
                    "*": {"*": ["abi", "metadata", "evm.bytecode", "evm.sourceMap"]}
                }
            },
        },
        solc_version=solc_version,
    )

    contract_data = compiled["contracts"]["EvidenceStorage.sol"]["EvidenceStorage"]
    abi = contract_data["abi"]
    bytecode = contract_data["evm"]["bytecode"]["object"]

    abi_path.write_text(json.dumps(abi, indent=2), encoding="utf-8")
    print(f"Updated ABI at {abi_path}")

    w3 = Web3(Web3.HTTPProvider(settings.GANACHE_RPC_URL))
    if not w3.is_connected():
        print(f"Error: Could not connect to Ganache at {settings.GANACHE_RPC_URL}.")
        print("Start Ganache first and verify GANACHE_RPC_URL in backend/.env.")
        sys.exit(1)

    if settings.GANACHE_ACCOUNT_ADDRESS:
        deployer = w3.to_checksum_address(settings.GANACHE_ACCOUNT_ADDRESS)
    else:
        accounts = w3.eth.accounts
        if not accounts:
            print("Error: No unlocked accounts found on Ganache node.")
            sys.exit(1)
        deployer = accounts[0]

    print(f"Deploying EvidenceStorage from Ganache dev account: {deployer}")
    contract = w3.eth.contract(abi=abi, bytecode=bytecode)
    tx_hash = contract.constructor().transact({"from": deployer})
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)

    contract_address = receipt.contractAddress
    print("\nDeployment succeeded!")
    print(f"Transaction Hash : {tx_hash.hex()}")
    print(f"Block Number     : {receipt.blockNumber}")
    print(f"Contract Address : {contract_address}")
    print("\nAdd this line to backend/.env:")
    print(f"CONTRACT_ADDRESS={contract_address}")


if __name__ == "__main__":
    main()
