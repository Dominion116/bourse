import fhevmPlugin from '@fhevm/hardhat-plugin-v3';
import hardhatToolboxViemPlugin from '@nomicfoundation/hardhat-toolbox-viem';
import { configVariable, defineConfig } from 'hardhat/config';

const solc = { version: '0.8.27', settings: { evmVersion: 'cancun', optimizer: { enabled: true, runs: 200 } } } as const;

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, fhevmPlugin],
  // Tests run on the same optimized bytecode that gets deployed.
  solidity: { profiles: { default: solc, production: solc } },
  // Only `npm run verify` uses this key, and only for BscScan.
  verify: { etherscan: { apiKey: configVariable('ETHERSCAN_API_KEY') } },
  networks: {
    hardhatMainnet: { type: 'edr-simulated', chainType: 'l1' },
    bscTestnet: {
      type: 'http',
      chainType: 'generic',
      chainId: 97,
      url: process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet.bnbchain.org',
      accounts: [configVariable('DEPLOYER_PRIVATE_KEY')],
    },
  },
});
