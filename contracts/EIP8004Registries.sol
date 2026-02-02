// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title Minimal EIP-8004 Registry Implementation
 * @notice For Hackathon Demonstration Purposes on Arbitrum Sepolia
 */

contract AgentIdentityRegistry {
    // Maps Agent Address -> Metadata URL (DID/Profile)
    mapping(address => string) public agentMetadata;
    // Maps Agent Address -> Registered Boolean
    mapping(address => bool) public isRegistered;

    event AgentRegistered(address indexed agent, string metadata);

    function registerAgent(string memory _metadata) external {
        agentMetadata[msg.sender] = _metadata;
        isRegistered[msg.sender] = true;
        emit AgentRegistered(msg.sender, _metadata);
    }
}

contract AgentValidatorRegistry {
    // Maps Agent Address -> Validator Address (The entity that vouches for the agent)
    // In our case, this would ideally be the TEE Enclave attestation verificator
    mapping(address => address) public agentValidators;
    
    event ValidatorAssigned(address indexed agent, address indexed validator);

    function assignValidator(address _agent, address _validator) external {
        // Simplified: In a real scenario, the Validator would sign this.
        // For the demo, we allow self-assignment to simulate the TEE handshake.
        agentValidators[_agent] = _validator;
        emit ValidatorAssigned(_agent, _validator);
    }
}
