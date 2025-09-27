const { ethers } = require('ethers');
const fs = require('fs');
const { createProvider } = require('./configs/chain');

async function checkWallets() {
    console.log('🔍 Checking Wallets for Real Trading');
    console.log('═══════════════════════════════════════');
    
    try {
        // Load private keys
        if (!fs.existsSync('privatekey.txt')) {
            console.log('❌ privatekey.txt not found!');
            return;
        }
        
        const privateKeys = fs.readFileSync('privatekey.txt', 'utf8')
            .split('\n')
            .map(line => line.trim())
            .filter(line => line && line.startsWith('0x'));
        
        if (privateKeys.length === 0) {
            console.log('❌ No private keys found in privatekey.txt');
            return;
        }
        
        console.log(`📊 Found ${privateKeys.length} wallets`);
        
        // Create provider
        const provider = await createProvider('SEED');
        
        // Check each wallet
        for (let i = 0; i < privateKeys.length; i++) {
            const privateKey = privateKeys[i];
            const wallet = new ethers.Wallet(privateKey);
            
            console.log(`\n🔍 Wallet ${i + 1}: ${wallet.address}`);
            
            try {
                // Check ETH balance (for gas)
                const ethBalance = await provider.getBalance(wallet.address);
                const ethBalanceFormatted = ethers.formatEther(ethBalance);
                console.log(`   💰 ETH Balance: ${ethBalanceFormatted} ETH`);
                
                if (parseFloat(ethBalanceFormatted) < 0.001) {
                    console.log(`   ⚠️  Low ETH balance! Need at least 0.001 ETH for gas`);
                }
                
                // Check SUPR balance
                const suprAddress = '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B';
                const suprContract = new ethers.Contract(suprAddress, [
                    'function balanceOf(address owner) view returns (uint256)',
                    'function decimals() view returns (uint8)',
                    'function symbol() view returns (string)'
                ], provider);
                
                try {
                    const suprBalance = await suprContract.balanceOf(wallet.address);
                    const decimals = await suprContract.decimals();
                    const symbol = await suprContract.symbol();
                    const suprBalanceFormatted = ethers.formatUnits(suprBalance, decimals);
                    
                    console.log(`   🪙 ${symbol} Balance: ${suprBalanceFormatted} ${symbol}`);
                    
                    if (parseFloat(suprBalanceFormatted) < 0.1) {
                        console.log(`   ⚠️  Low SUPR balance! Need at least 0.1 SUPR to swap`);
                    }
                } catch (suprError) {
                    console.log(`   ❌ Could not check SUPR balance: ${suprError.message}`);
                }
                
            } catch (error) {
                console.log(`   ❌ Error checking wallet: ${error.message}`);
            }
        }
        
        console.log('\n📋 Summary:');
        console.log('   • Make sure wallets have SUPR tokens');
        console.log('   • Make sure wallets have ETH for gas fees');
        console.log('   • Run: npm run test-production');
        console.log('   • Run: npm run swap-only');
        
    } catch (error) {
        console.error('❌ Error checking wallets:', error.message);
    }
}

// Run if called directly
if (require.main === module) {
    checkWallets().catch(console.error);
}

module.exports = checkWallets;
