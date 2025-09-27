const { ethers } = require('ethers');
const { createProvider } = require('./configs/chain.js');

async function sendSEED() {
    try {
        console.log('🚀 Starting SEED Transfer...');
        
        // ตั้งค่า
        const fromPrivateKey = '0xf92301bbc180d0cfade00724b94dcb0ed2e7d7602cb06883e1cfed0773e872aa';
        const toAddress = '0xadbA787A3Dc59139C02516ECA5C5863E7D05Ac6F';
        const amount = 20; // จำนวน SEED ที่ต้องการส่ง
        
        // ตรวจสอบ address
        console.log(`📥 Original address: ${toAddress}`);
        console.log(`📥 Address length: ${toAddress.length}`);
        console.log(`📥 Address valid: ${ethers.isAddress(toAddress)}`);
        
        // ใช้ address โดยตรง
        const finalAddress = toAddress;
        console.log(`📥 Final address: ${finalAddress}`);
        
        // เชื่อมต่อ SEED network
        console.log('🔄 Connecting to SEED network...');
        const provider = new ethers.JsonRpcProvider('https://mainnet.superseed.xyz', {
            name: 'SEED',
            chainId: 5330
        });
        
        // สร้าง wallet โดยไม่ใช้ ENS และใช้ provider โดยตรง
        const wallet = new ethers.Wallet(fromPrivateKey, provider);
        
        console.log(`📤 From: ${wallet.address}`);
        console.log(`📥 To: ${finalAddress}`);
        console.log(`💰 Amount: ${amount} SEED`);
        
        // ตรวจสอบยอดเงินในกระเป๋า
        const balance = await provider.getBalance(wallet.address);
        const balanceEth = ethers.formatEther(balance);
        console.log(`💰 Current ETH balance: ${balanceEth} ETH`);
        
        // ตรวจสอบยอด SEED token
        const SEED_ADDRESS = '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B'; // SEED token address
        const ERC20_ABI = [
            "function balanceOf(address owner) view returns (uint256)",
            "function transfer(address to, uint256 amount) returns (bool)",
            "function decimals() view returns (uint8)"
        ];
        
        const seedContract = new ethers.Contract(SEED_ADDRESS, ERC20_ABI, wallet);
        const seedBalance = await seedContract.balanceOf(wallet.address);
        const decimals = await seedContract.decimals();
        const seedBalanceFormatted = ethers.formatUnits(seedBalance, decimals);
        
        console.log(`🌱 Current SEED balance: ${seedBalanceFormatted} SEED`);
        
        // ตรวจสอบว่ามี SEED เพียงพอหรือไม่
        const amountToSend = ethers.parseUnits(amount.toString(), decimals);
        if (seedBalance < amountToSend) {
            console.log(`❌ Insufficient SEED balance. Need ${amount} SEED, have ${seedBalanceFormatted} SEED`);
            return;
        }
        
        // ส่ง SEED
        console.log(`🔄 Sending ${amount} SEED...`);
        
        try {
            const tx = await seedContract.transfer(finalAddress, amountToSend, {
                gasLimit: 100000,
                maxFeePerGas: ethers.parseUnits('0.001', 'gwei'),
                maxPriorityFeePerGas: ethers.parseUnits('0.0001', 'gwei')
            });
            
            console.log(`📤 Transaction sent: ${tx.hash}`);
            console.log('⏳ Waiting for confirmation...');
            
            const receipt = await tx.wait();
            
            if (receipt.status === 1) {
                console.log('✅ SEED transfer successful!');
                console.log(`🧾 Transaction hash: ${tx.hash}`);
                console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);
                
                // คำนวณค่าใช้จ่าย
                const gasCostWei = receipt.gasUsed * tx.gasPrice;
                const gasCostEth = ethers.formatEther(gasCostWei);
                const gasCostUsd = parseFloat(gasCostEth) * 3000; // ETH price ~$3000
                const gasCostThb = gasCostUsd * 35; // THB rate ~35
                
                console.log(`💰 Gas cost: ${gasCostEth} ETH`);
                console.log(`💵 Gas cost: $${gasCostUsd.toFixed(4)} USD`);
                console.log(`🇹🇭 Gas cost: ฿${gasCostThb.toFixed(2)} THB`);
                
                // ตรวจสอบยอด SEED หลังส่ง
                const newSeedBalance = await seedContract.balanceOf(wallet.address);
                const newSeedBalanceFormatted = ethers.formatUnits(newSeedBalance, decimals);
                console.log(`🌱 New SEED balance: ${newSeedBalanceFormatted} SEED`);
                
            } else {
                console.log('❌ SEED transfer failed');
            }
            
        } catch (error) {
            if (error.message.includes('network does not support ENS')) {
                console.log('⚠️ ENS error detected, trying raw transaction method...');
                
                try {
                    // ใช้ raw transaction
                    const transferData = seedContract.interface.encodeFunctionData('transfer', [finalAddress, amountToSend]);
                    
                    const tx = await wallet.sendTransaction({
                        to: SEED_ADDRESS,
                        data: transferData,
                        gasLimit: 100000,
                        gasPrice: ethers.parseUnits('0.001', 'gwei')
                    });
                    
                    console.log(`📤 Transaction sent: ${tx.hash}`);
                    console.log('⏳ Waiting for confirmation...');
                    
                    const receipt = await tx.wait();
                    
                    if (receipt.status === 1) {
                        console.log('✅ SEED transfer successful!');
                        console.log(`🧾 Transaction hash: ${tx.hash}`);
                        console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);
                        
                        // คำนวณค่าใช้จ่าย
                        const gasCostWei = receipt.gasUsed * tx.gasPrice;
                        const gasCostEth = ethers.formatEther(gasCostWei);
                        const gasCostUsd = parseFloat(gasCostEth) * 3000; // ETH price ~$3000
                        const gasCostThb = gasCostUsd * 35; // THB rate ~35
                        
                        console.log(`💰 Gas cost: ${gasCostEth} ETH`);
                        console.log(`💵 Gas cost: $${gasCostUsd.toFixed(4)} USD`);
                        console.log(`🇹🇭 Gas cost: ฿${gasCostThb.toFixed(2)} THB`);
                        
                        // ตรวจสอบยอด SEED หลังส่ง
                        const newSeedBalance = await seedContract.balanceOf(wallet.address);
                        const newSeedBalanceFormatted = ethers.formatUnits(newSeedBalance, decimals);
                        console.log(`🌱 New SEED balance: ${newSeedBalanceFormatted} SEED`);
                        
                    } else {
                        console.log('❌ SEED transfer failed');
                    }
                    
                } catch (rawError) {
                    console.log('❌ Raw transaction also failed:', rawError.message);
                    throw rawError;
                }
            } else {
                throw error;
            }
        }
        
    } catch (error) {
        console.error('❌ Error sending SEED:', error.message);
    }
}

// รันฟังก์ชัน
sendSEED();
