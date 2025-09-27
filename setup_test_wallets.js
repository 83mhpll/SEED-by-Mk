const { ethers } = require('ethers');
const fs = require('fs');

function generateTestWallets() {
    console.log('🔑 Generating 2 test wallets...');
    
    const wallets = [];
    
    for (let i = 0; i < 2; i++) {
        const wallet = ethers.Wallet.createRandom();
        wallets.push({
            address: wallet.address,
            privateKey: wallet.privateKey,
            mnemonic: wallet.mnemonic.phrase
        });
    }
    
    // Save to privatekey.txt
    const privateKeys = wallets.map(w => w.privateKey).join('\n');
    fs.writeFileSync('privatekey.txt', privateKeys);
    
    console.log('✅ Test wallets generated and saved to privatekey.txt');
    console.log('\n📋 Wallet Details:');
    
    wallets.forEach((wallet, index) => {
        console.log(`\n${index + 1}. Wallet ${index + 1}:`);
        console.log(`   Address: ${wallet.address}`);
        console.log(`   Private Key: ${wallet.privateKey}`);
        console.log(`   Mnemonic: ${wallet.mnemonic}`);
    });
    
    console.log('\n⚠️  IMPORTANT:');
    console.log('   • These are TEST wallets with NO funds');
    console.log('   • Add SUPR tokens to test swapping');
    console.log('   • Use at your own risk');
    
    return wallets;
}

// Run if called directly
if (require.main === module) {
    generateTestWallets();
}

module.exports = generateTestWallets;
