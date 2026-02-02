# iExec Deployment Guide

## 1. Prerequisites
- `iapp` CLI installed.
- Arbitrum Sepolia RLC tokens (from iExec Faucet).
- Docker installed and running.

## 2. Configuration
Ensure `iapp.config.json` has the correct chain:
```json
{
  "defaultChain": "arbitrum-sepolia-testnet",
  "projectName": "the-unshakable-hand"
}
```

## 3. Build & Deploy
```bash
iapp deploy
```
This command will:
1. Build the Docker image.
2. Push it to the registry.
3. Register the app on the iExec protocol.
4. (Optionally) Sconify the application if `--tee` is used.

## 4. Running the Agent
Once deployed, you can trigger the agent using:
```bash
iapp run <app_address> --args "<operator_address> <signature> <protected_data_address> <nonce>"
```
The signature must be generated using `scripts/operator_trigger.js`.
