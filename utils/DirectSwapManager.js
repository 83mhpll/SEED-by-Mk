const { ethers } = require('ethers');
const { createProvider } = require('../configs/chain.js');

// Direct DEX swap manager for SEED network
class DirectSwapManager {
    constructor() {
        this.provider = null;
        this.routerAddress = '0x9c12939390052919aF3155f41Bf4160Fd3666A6f'; // Velodrome router on SEED
        this.routerABI = [
            "function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)",
            "function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts)"
        ];
        this.erc20ABI = [
            "function balanceOf(address owner) view returns (uint256)",
            "function transfer(address to, uint256 amount) returns (bool)",
            "function transferFrom(address from, address to, uint256 amount) returns (bool)",
            "function approve(address spender, uint256 amount) returns (bool)",
            "function allowance(address owner, address spender) view returns (uint256)",
            "function decimals() view returns (uint8)",
            "function symbol() view returns (string)"
        ];
    }

    async initialize() {
        try {
            this.provider = await createProvider('SEED');
            console.log('✅ DirectSwapManager initialized');
            return true;
        } catch (error) {
            console.log('❌ Failed to initialize DirectSwapManager:', error.message);
            return false;
        }
    }

    // Get token balance
    async getTokenBalance(walletAddress, tokenAddress) {
        try {
            const tokenContract = new ethers.Contract(tokenAddress, this.erc20ABI, this.provider);
            
            const balance = await tokenContract.balanceOf(walletAddress);
            const decimals = await tokenContract.decimals();
            const symbol = await tokenContract.symbol();
            
            return {
                raw: balance,
                formatted: ethers.formatUnits(balance, decimals),
                decimals: decimals,
                symbol: symbol
            };
        } catch (error) {
            console.log(`❌ Error getting token balance: ${error.message}`);
            return null;
        }
    }

    // Check and approve token
    async checkAndApproveToken(wallet, tokenAddress, spenderAddress, amount) {
        try {
            const tokenContract = new ethers.Contract(tokenAddress, this.erc20ABI, wallet);
            
            // Check current allowance
            const currentAllowance = await tokenContract.allowance(wallet.address, spenderAddress);
            
            if (currentAllowance < amount) {
                console.log('🔓 Approving token spend...');
                
                // Approve maximum amount for future transactions
                const maxApproval = ethers.MaxUint256;
                const approveTx = await tokenContract.approve(spenderAddress, maxApproval);
                
                console.log(`⏳ Approval transaction sent: ${approveTx.hash}`);
                const receipt = await approveTx.wait();
                
                if (receipt.status === 1) {
                    console.log('✅ Token approval successful');
                    return true;
                } else {
                    console.log('❌ Token approval failed');
                    return false;
                }
            } else {
                console.log(`✅ Token already approved (allowance: ${ethers.formatUnits(currentAllowance, 18)})`);
                return true;
            }
        } catch (error) {
            console.log(`❌ Error approving token: ${error.message}`);
            return false;
        }
    }

    // Get expected output amount
    async getExpectedOutput(amountIn, path) {
        try {
            const router = new ethers.Contract(this.routerAddress, this.routerABI, this.provider);
            const amounts = await router.getAmountsOut(amountIn, path);
            return amounts[amounts.length - 1]; // Last amount is the output
        } catch (error) {
            console.log(`❌ Error getting expected output: ${error.message}`);
            return null;
        }
    }

    // Direct SUPR to USDC swap
    async swapSUPRToUSDC(privateKey, amount) {
        try {
            const wallet = new ethers.Wallet(privateKey, this.provider);
            console.log(`🔄 Direct swapping ${amount} SUPR to USDC...`);

            // Token addresses
            const SUPR_ADDRESS = '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B';
            const USDC_ADDRESS = '0xC316C8252B5F2176d0135Ebb0999E99296998F2e';

            // Check SUPR balance
            const suprBalance = await this.getTokenBalance(wallet.address, SUPR_ADDRESS);
            if (!suprBalance) {
                return { success: false, error: 'Failed to get SUPR balance' };
            }

            console.log(`💰 SUPR Balance: ${suprBalance.formatted} ${suprBalance.symbol}`);

            // Parse amount
            const amountIn = ethers.parseUnits(amount.toString(), suprBalance.decimals);
            
            // Check if wallet has enough SUPR
            if (amountIn > suprBalance.raw) {
                return { success: false, error: `Insufficient SUPR balance. Need ${amount} SUPR, have ${suprBalance.formatted} SUPR` };
            }

            // Approve SUPR token
            const approved = await this.checkAndApproveToken(
                wallet, 
                SUPR_ADDRESS, 
                this.routerAddress, 
                amountIn
            );

            if (!approved) {
                return { success: false, error: 'Token approval failed' };
            }

            // Calculate minimum output using price estimation
            const suprPrice = parseFloat(process.env.SUPR_PRICE || '434.46');
            const suprToUsdcRate = 1 / suprPrice; // 1 SUPR = 1/434.46 USDC
            const slippage = 0.001; // 0.1% slippage for maximum efficiency
            
            const expectedUsdcOut = Number(ethers.formatUnits(amountIn, 18)) * suprToUsdcRate;
            const minAmountOut = ethers.parseUnits((expectedUsdcOut * (1 - slippage)).toFixed(6), 6);

            console.log(`💱 SUPR->USDC Rate: ${suprToUsdcRate.toFixed(6)}`);
            console.log(`💰 Expected USDC out: ${expectedUsdcOut.toFixed(6)}`);
            console.log(`🎯 Min USDC out (0.1% slippage): ${ethers.formatUnits(minAmountOut, 6)}`);

            // Execute swap
            const router = new ethers.Contract(this.routerAddress, this.routerABI, wallet);
            
            // Set deadline (10 minutes from now)
            const deadline = Math.floor(Date.now() / 1000) + 600;
            
            // Create path: SUPR -> USDC
            const path = [SUPR_ADDRESS, USDC_ADDRESS];
            
            console.log(`🔄 Executing direct swap...`);
            console.log(`📋 Path: ${path.join(' -> ')}`);
            console.log(`⏰ Deadline: ${deadline}`);

            const tx = await router.swapExactTokensForTokens(
                amountIn,
                minAmountOut,
                path,
                wallet.address,
                deadline,
                {
                    gasLimit: 30000, // Ultra low gas limit for maximum speed
                    maxFeePerGas: ethers.parseUnits('0.001', 'gwei'), // Ultra ultra ultra low gas price
                    maxPriorityFeePerGas: ethers.parseUnits('0.0001', 'gwei') // Minimal priority fee
                }
            );

            console.log(`📤 Swap transaction sent: ${tx.hash}`);
            console.log('⏳ Waiting for confirmation...');

            const receipt = await tx.wait();

            if (receipt.status === 1) {
                // Calculate gas cost in ETH and USD
                const gasUsed = receipt.gasUsed || 0;
                const gasPrice = tx.gasPrice || tx.maxFeePerGas || 0;
                const gasCostWei = BigInt(gasUsed) * BigInt(gasPrice);
                const gasCostEth = ethers.formatEther(gasCostWei);
                
                // Get current ETH price (simplified - you can add real price fetching)
                const ethPriceUsd = 3000; // Approximate ETH price in USD
                const gasCostUsd = parseFloat(gasCostEth || '0') * ethPriceUsd;
                const gasCostThb = gasCostUsd * 35; // Approximate THB rate
                
                console.log('✅ Direct swap successful!');
                console.log(`🧾 Transaction hash: ${tx.hash}`);
                console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);
                console.log(`💰 Gas cost: ${gasCostEth} ETH`);
                console.log(`💵 Gas cost: $${gasCostUsd.toFixed(4)} USD`);
                console.log(`🇹🇭 Gas cost: ฿${gasCostThb.toFixed(2)} THB`);
                
                return {
                    success: true,
                    hash: tx.hash,
                    gasUsed: receipt.gasUsed.toString(),
                    gasCostEth: gasCostEth,
                    gasCostUsd: gasCostUsd,
                    gasCostThb: gasCostThb
                };
            } else {
                console.log('❌ Direct swap transaction failed');
                return {
                    success: false,
                    error: 'Transaction failed'
                };
            }

        } catch (error) {
            console.log(`❌ Direct swap error: ${error.message}`);
            console.log(`🔍 Error details:`, error);
            return {
                success: false,
                error: error.message,
                gasCostEth: '0',
                gasCostUsd: 0,
                gasCostThb: 0
            };
        }
    }
}

module.exports = { DirectSwapManager };
