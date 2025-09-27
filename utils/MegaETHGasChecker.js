require('dotenv').config();
const { ethers } = require('ethers');
const { getEIP1559GasConfig } = require('../configs/config');

/**
 * MegaETH Gas Checker Utility
 * 🚫 NO HARDCODED VALUES - Always fetch real gas prices from MegaETH network
 */
class MegaETHGasChecker {
    constructor() {
        this.rpcUrl = process.env.RPC_URL || 'https://carrot.megaeth.com/rpc';
        this.chainId = parseInt(process.env.CHAIN_ID) || 6342;
        this.networkName = process.env.NETWORK_NAME || 'MegaETH Testnet';
    }

    /**
     * Test connection to MegaETH network
     */
    async testConnection() {
        try {
            console.log(`🌐 Testing connection to ${this.networkName}...`);
            console.log(`🔗 RPC URL: ${this.rpcUrl}`);
            console.log(`🆔 Chain ID: ${this.chainId}`);
            
            const provider = new ethers.JsonRpcProvider(this.rpcUrl);
            
            // Test basic connection
            const network = await provider.getNetwork();
            console.log(`✅ Connected to network: ${network.name} (Chain ID: ${network.chainId})`);
            
            // Get latest block
            const blockNumber = await provider.getBlockNumber();
            console.log(`📦 Latest block: ${blockNumber}`);
            
            return { success: true, provider, network, blockNumber };
            
        } catch (error) {
            console.log(`❌ Connection failed: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Fetch real gas prices from MegaETH network
     */
    async fetchRealGasPrices() {
        try {
            console.log(`\n⛽ Fetching REAL gas prices from MegaETH network...`);
            console.log(`🚫 NO HARDCODED VALUES - All prices fetched dynamically`);
            
            const provider = new ethers.JsonRpcProvider(this.rpcUrl);
            
            // Get raw fee data from network
            const feeData = await provider.getFeeData();
            
            console.log(`\n📊 Raw Network Fee Data:`);
            console.log(`   gasPrice: ${feeData.gasPrice ? feeData.gasPrice.toString() + ' wei' : 'Not available'}`);
            console.log(`   maxFeePerGas: ${feeData.maxFeePerGas ? feeData.maxFeePerGas.toString() + ' wei' : 'Not available'}`);
            console.log(`   maxPriorityFeePerGas: ${feeData.maxPriorityFeePerGas ? feeData.maxPriorityFeePerGas.toString() + ' wei' : 'Not available'}`);
            
            // Convert to Gwei for readability
            if (feeData.gasPrice) {
                const gasPriceGwei = ethers.formatUnits(feeData.gasPrice, 'gwei');
                console.log(`   gasPrice: ${gasPriceGwei} Gwei`);
            }
            
            if (feeData.maxFeePerGas) {
                const maxFeeGwei = ethers.formatUnits(feeData.maxFeePerGas, 'gwei');
                console.log(`   maxFeePerGas: ${maxFeeGwei} Gwei`);
            }
            
            if (feeData.maxPriorityFeePerGas) {
                const priorityFeeGwei = ethers.formatUnits(feeData.maxPriorityFeePerGas, 'gwei');
                console.log(`   maxPriorityFeePerGas: ${priorityFeeGwei} Gwei`);
            }

            // Test our gas configuration function
            console.log(`\n🔧 Testing getEIP1559GasConfig function...`);
            const gasConfig = await getEIP1559GasConfig(provider);
            
            console.log(`\n✅ Final Gas Configuration for Transactions:`);
            if (gasConfig.type === 2) {
                console.log(`   Transaction Type: EIP-1559 (Type 2)`);
                console.log(`   maxFeePerGas: ${gasConfig.maxFeePerGas.toString()} wei`);
                console.log(`   maxPriorityFeePerGas: ${gasConfig.maxPriorityFeePerGas.toString()} wei`);
                
                // Convert to Gwei
                const maxFeeGwei = ethers.formatUnits(gasConfig.maxFeePerGas, 'gwei');
                const priorityFeeGwei = ethers.formatUnits(gasConfig.maxPriorityFeePerGas, 'gwei');
                console.log(`   maxFeePerGas: ${maxFeeGwei} Gwei`);
                console.log(`   maxPriorityFeePerGas: ${priorityFeeGwei} Gwei`);
            } else {
                console.log(`   Transaction Type: Legacy (Type 0)`);
                console.log(`   gasPrice: ${gasConfig.gasPrice.toString()} wei`);
                
                // Convert to Gwei
                const gasPriceGwei = ethers.formatUnits(gasConfig.gasPrice, 'gwei');
                console.log(`   gasPrice: ${gasPriceGwei} Gwei`);
            }
            
            return { success: true, rawFeeData: feeData, gasConfig };
            
        } catch (error) {
            console.log(`❌ Failed to fetch gas prices: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Run complete MegaETH network test
     */
    async runCompleteTest() {
        console.log(`🎯 MegaETH Network & Gas Price Test`);
        console.log(`🚫 NO HARDCODED VALUES - Testing real network data`);
        console.log(`═`.repeat(60));
        
        // Test connection
        const connectionTest = await this.testConnection();
        if (!connectionTest.success) {
            console.log(`❌ Cannot proceed - Network connection failed`);
            return { success: false, error: connectionTest.error };
        }
        
        // Test gas prices
        const gasPriceTest = await this.fetchRealGasPrices();
        if (!gasPriceTest.success) {
            console.log(`❌ Gas price fetch failed`);
            return { success: false, error: gasPriceTest.error };
        }
        
        console.log(`\n✅ All tests passed! MegaETH network is ready for transactions.`);
        console.log(`🔥 Gas prices are fetched dynamically from real network data.`);
        console.log(`🚫 NO HARDCODED VALUES used anywhere.`);
        
        return { 
            success: true, 
            connection: connectionTest, 
            gasPrices: gasPriceTest 
        };
    }
}

module.exports = MegaETHGasChecker;

// Allow running this file directly for testing
if (require.main === module) {
    const checker = new MegaETHGasChecker();
    checker.runCompleteTest().catch(console.error);
} 