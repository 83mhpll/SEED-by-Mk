const { ethers } = require('ethers');
const { createProvider } = require('../configs/chain.js');
const { UniversalRouterContract, UniversalRouterAbi } = require('../abi/UniversalRouter.js');

// Token addresses on SEED network
const TOKENS = {
    USDC: '0xC316C8252B5F2176d0135Ebb0999E99296998F2e',
    SUPR: '0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B',
    CLPOOL: '0x269f196191bd454bD6A4802b194091cA22e5f449'
};

// ERC20 ABI for token operations
const ERC20_ABI = [
    "function balanceOf(address owner) view returns (uint256)",
    "function transfer(address to, uint256 amount) returns (bool)",
    "function approve(address spender, uint256 amount) returns (bool)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)"
];

class SwapManager {
    constructor() {
        this.provider = null;
        this.universalRouter = null;
        this.permit2Address = null;
        this.weth9 = null;
    }

    // Quote minOut from a Velodrome V2 stable pair (optional)
    async quoteMinOutV2(amountIn, tokenIn, stablePairAddr) {
        try {
            if (!stablePairAddr) return 0n;
            const PAIR_ABI = [
                "function getAmountOut(uint256 amountIn, address tokenIn) view returns (uint256 amountOut)"
            ];
            const pair = new ethers.Contract(stablePairAddr, PAIR_ABI, this.provider);
            const out = await pair.getAmountOut(amountIn, tokenIn);
            const slippageBps = 10n; // 0.1% - minimal slippage for maximum efficiency
            return out - (out * slippageBps / 10000n);
        } catch (_) {
            return 0n;
        }
    }

    // Initialize provider and contracts
    async initialize() {
        try {
            this.provider = await createProvider('SEED');
            this.universalRouter = new ethers.Contract(
                UniversalRouterContract,
                UniversalRouterAbi,
                this.provider
            );
            try {
                this.permit2Address = await this.universalRouter.PERMIT2();
                console.log(`🔑 PERMIT2 address: ${this.permit2Address}`);
            } catch (err) {
                console.log('⚠️  Failed to read PERMIT2 address from router, approval may fail:', err.message);
            }
            try {
                this.weth9 = await this.universalRouter.WETH9();
                console.log(`💧 WETH9 address: ${this.weth9}`);
            } catch (err) {
                console.log('⚠️  Failed to read WETH9 from router:', err.message);
            }
            console.log('✅ SwapManager initialized');
            return true;
        } catch (error) {
            console.log('❌ Failed to initialize SwapManager:', error.message);
            return false;
        }
    }

    // Get token balance
    async getTokenBalance(walletAddress, tokenAddress) {
        try {
            // Create a fresh provider to avoid ENS issues
            const provider = await createProvider('SEED');
            const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
            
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

    // Check and approve token if needed
    async checkAndApproveToken(wallet, tokenAddress, spenderAddress, amount) {
        try {
            const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, wallet);
            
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

    // Execute swap using UniversalRouter contract properly
    async executeSwap(privateKey, swapData) {
        try {
            const wallet = new ethers.Wallet(privateKey, this.provider);
            console.log(`🔄 Executing swap for wallet: ${wallet.address}`);

            // Create contract instance with wallet using proper ABI
            const routerContract = new ethers.Contract(
                UniversalRouterContract,
                UniversalRouterAbi,
                wallet
            );

            console.log(`📋 Commands: ${swapData.commands}`);
            console.log(`📋 Inputs length: ${swapData.inputs.length}`);

            for (let i = 0; i < swapData.inputs.length; i++) {
                console.log(`🔍 DEBUG - Input[${i}]: ${swapData.inputs[i]}`);
            }

            // Use the execute function WITHOUT deadline to match on-chain example
            const executeFunction = routerContract["execute(bytes,bytes[])"];
            
            // Dynamically estimate gas with better error handling
            let gasEstimate;
            try {
                gasEstimate = await executeFunction.estimateGas(
                    swapData.commands,
                    swapData.inputs,
                    { value: swapData.value || 0 }
                );
            } catch (estimateError) {
                console.log(`❌ Gas estimation failed: ${estimateError.message}`);
                // Try with a higher gas limit for estimation
                try {
                    gasEstimate = await executeFunction.estimateGas(
                        swapData.commands,
                        swapData.inputs,
                        { value: swapData.value || 0, gasLimit: 5000000n } // 5M gas limit for estimation
                    );
                    console.log('✅ Gas estimation succeeded with higher limit');
                } catch (secondError) {
                    console.log(`❌ Secondary gas estimation also failed: ${secondError.message}`);
                    throw estimateError; // Throw original error
                }
            }
            const gasLimit = gasEstimate * 10001n / 10000n; // Add 0.01% buffer for maximum efficiency

            // Get current gas price and set optimized fees
            const feeData = await this.provider.getFeeData();
            const maxFeePerGas = feeData.maxFeePerGas * 10000001n / 10000000n; // 0.00001% above current for maximum efficiency
            const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas * 10000001n / 10000000n; // 0.00001% above current for maximum efficiency

            console.log(`⛽ Gas estimate: ${gasEstimate.toString()}`);
            console.log(`⛽ Gas limit (+0.1%): ${gasLimit.toString()}`);
            console.log(`💰 Max fee per gas: ${ethers.formatUnits(maxFeePerGas, 'gwei')} gwei`);
            console.log(`💰 Max priority fee: ${ethers.formatUnits(maxPriorityFeePerGas, 'gwei')} gwei`);

            // Execute using specific function
            const tx = await executeFunction(
                swapData.commands,
                swapData.inputs,
                {
                    value: swapData.value || 0,
                    gasLimit: gasLimit,
                    maxFeePerGas: maxFeePerGas,
                    maxPriorityFeePerGas: maxPriorityFeePerGas
                }
            );

            console.log(`📤 Swap transaction sent: ${tx.hash}`);
            console.log('⏳ Waiting for confirmation...');

            const receipt = await tx.wait();

            if (receipt.status === 1) {
                console.log('✅ Swap successful!');
                console.log(`🧾 Transaction hash: ${tx.hash}`);
                console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);
                return {
                    success: true,
                    hash: tx.hash,
                    gasUsed: receipt.gasUsed.toString()
                };
            } else {
                console.log('❌ Swap transaction failed');
                return {
                    success: false,
                    error: 'Transaction failed'
                };
            }

        } catch (error) {
            console.log(`❌ Swap execution error: ${error.message}`);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Create V2 route bytes: tokenIn(20) + stable(1) + tokenOut(20)
    createV2RouteBytes(tokenIn, tokenOut, stable = true) {
        const a = tokenIn.toLowerCase().slice(2);
        const b = tokenOut.toLowerCase().slice(2);
        const s = stable ? '01' : '00';
        return '0x' + a + s + b;
    }

    // Create swap data for USDC -> SUPR using V2 (Velodrome-style) encoding
    createUSDCToSUPRSwapData(amountIn, minAmountOut, recipient) {
        // Command 0x08 for V2_SWAP_EXACT_IN
        const commands = "0x08";
        
        // Encode V2 swap parameters: recipient, amountIn, amountOutMin, routeBytes, payerIsUser
        const inputs = [
            ethers.AbiCoder.defaultAbiCoder().encode(
                ["address", "uint256", "uint256", "bytes", "bool"],
                [
                    recipient, // recipient address (wallet address ตามตัวอย่าง)
                    amountIn, // amountIn
                    minAmountOut, // amountOutMinimum 
                    this.createV2RouteBytes(TOKENS.USDC, TOKENS.SUPR, true), // encoded route bytes (stable pool)
                    true // payerIsUser (ตามตัวอย่างที่สำเร็จ)
                ]
            )
        ];

        return {
            commands: commands,
            inputs: inputs,
            value: 0
        };
    }

    // Create swap data for SUPR -> USDC using V2 (Velodrome-style) encoding
    createSUPRToUSDCSwapData(amountIn, minAmountOut, recipient) {
        const commands = "0x08"; // V2_SWAP_EXACT_IN command
        const inputs = [
            ethers.AbiCoder.defaultAbiCoder().encode(
                ["address", "uint256", "uint256", "bytes", "bool"],
                [
                    recipient, // recipient (wallet address ตามตัวอย่าง)
                    amountIn, // amountIn
                    minAmountOut, // amountOutMinimum
                    this.createV2RouteBytes(TOKENS.SUPR, TOKENS.USDC, true), // encoded route bytes (stable pool)
                    true // payerIsUser (ตามตัวอย่างที่สำเร็จ)
                ]
            )
        ];

        return {
            commands: commands,
            inputs: inputs,
            value: 0
        };
    }

    // Create V3 swap path using provided fee (uint24)
    createV3SwapPath(tokenA, tokenB, fee) {
        const tokenAHex = tokenA.toLowerCase().slice(2);
        const tokenBHex = tokenB.toLowerCase().slice(2);
        const feeHex = fee.toString(16).padStart(6, '0');
        const pathHex = tokenAHex + feeHex + tokenBHex;
        return '0x' + pathHex;
    }

    // Read fee tier from CL pool (uint24 fee)
    async getPoolFee(poolAddress) {
        try {
            const feeAbi = ["function fee() view returns (uint24)"];
            const pool = new ethers.Contract(poolAddress, feeAbi, this.provider);
            const fee = await pool.fee();
            const feeNum = Number(fee);
            console.log(`🧪 Detected pool fee from ${poolAddress}: ${feeNum}`);
            return feeNum;
        } catch (e) {
            console.log(`⚠️  Cannot read fee() from pool ${poolAddress}: ${e.message}. Falling back to 200.`);
            return 200; // fallback to 0.02%
        }
    }

    // Try to discover a valid path by estimating gas across common fee tiers and optional WETH hop
    async discoverPathExactIn(inputToken, outputToken, amountIn, recipient, wallet) {
        const candidateFees = [200, 500, 2000, 3000, 10000]; // prioritize lower fees first
        const toHexFee = (fee) => fee.toString(16).padStart(6, '0');

        // Helper create packed path hex
        const createPackedPath = (t0, fee, t1) => {
            const a = t0.toLowerCase().slice(2);
            const b = t1.toLowerCase().slice(2);
            const f = toHexFee(fee);
            return '0x' + a + f + b;
        };

        // Use wallet (signer) for proper estimation
        const routerWrite = new ethers.Contract(UniversalRouterContract, UniversalRouterAbi, wallet);
        const exec = routerWrite["execute(bytes,bytes[])"];

        // 1-hop attempts
        for (const fee of candidateFees) {
            const path = createPackedPath(inputToken, fee, outputToken);
            const commands = '0x00';
            const inputs = [ethers.AbiCoder.defaultAbiCoder().encode(
                ["address","uint256","uint256","bytes","bool"],
                [recipient, amountIn, 0, path, true]
            )];
            try {
                console.log(`🔍 Trying 1-hop path with fee ${fee}: ${path}`);
                await exec.estimateGas(commands, inputs, { value: 0 });
                console.log(`✅ Found valid 1-hop path with fee ${fee}`);
                return { commands, inputs, pathUsed: path, hops: 1, feeCombo: [fee] };
            } catch (e) {
                console.log(`❌ 1-hop fee ${fee} failed: ${e.message}`);
            }
        }

        // 2-hop via WETH if available
        if (this.weth9) {
            for (const feeA of candidateFees) {
                for (const feeB of candidateFees) {
                    const a = inputToken.toLowerCase().slice(2);
                    const w = this.weth9.toLowerCase().slice(2);
                    const b = outputToken.toLowerCase().slice(2);
                    const path = '0x' + a + toHexFee(feeA) + w + toHexFee(feeB) + b;
                    const commands = '0x00';
                    const inputs = [ethers.AbiCoder.defaultAbiCoder().encode(
                        ["address","uint256","uint256","bytes","bool"],
                        [recipient, amountIn, 0, path, true]
                    )];
                    try {
                        console.log(`🔍 Trying 2-hop path with fees ${feeA}/${feeB}: ${path}`);
                        await exec.estimateGas(commands, inputs, { value: 0 });
                        console.log(`✅ Found valid 2-hop path with fees ${feeA}/${feeB}`);
                        return { commands, inputs, pathUsed: path, hops: 2, feeCombo: [feeA, feeB] };
                    } catch (e) {
                        console.log(`❌ 2-hop fees ${feeA}/${feeB} failed: ${e.message}`);
                    }
                }
            }
        }

        return null;
    }

    // Perform USDC -> SUPR swap
    async swapUSDCToSUPR(privateKey, amount, minAmountOut = null) {
        try {
            const wallet = new ethers.Wallet(privateKey, this.provider);
            
            // Get USDC balance
            const usdcBalance = await this.getTokenBalance(wallet.address, TOKENS.USDC);
            if (!usdcBalance) {
                return { success: false, error: 'Failed to get USDC balance' };
            }

            console.log(`💰 USDC Balance: ${usdcBalance.formatted} ${usdcBalance.symbol}`);

            // Parse amount
            const amountIn = ethers.parseUnits(amount.toString(), usdcBalance.decimals);
            
            // Check if wallet has enough USDC
            if (amountIn > usdcBalance.raw) {
                return { success: false, error: 'Insufficient USDC balance' };
            }

            // Approve USDC ให้ PERMIT2 (เพราะ payerIsUser = true)
            const spenderForApproval = this.permit2Address;
            const approved = await this.checkAndApproveToken(
                wallet, 
                TOKENS.USDC, 
                spenderForApproval, 
                amountIn
            );

            if (!approved) {
                return { success: false, error: 'Token approval failed' };
            }

            // Use exact template from successful transaction, only change recipient, amount, minOut
            const suprPrice = parseFloat(process.env.SUPR_PRICE || '434.46');
            const expectedOut = Number(amountIn) * suprPrice; // USDC (6 decimals) * price = SUPR (18 decimals)
            const slippageBps = 500; // 0.5% slippage
            const minOut = BigInt(Math.floor(expectedOut * (10000 - slippageBps) / 10000));
            
            // Template from successful transaction with dynamic values
            const template = 
                wallet.address.toLowerCase().slice(2).padStart(64, '0') +                    // recipient
                amountIn.toString(16).padStart(64, '0') +                                    // amountIn  
                minOut.toString(16).padStart(64, '0') +                                      // minAmountOut
                '00000000000000000000000000000000000000000000000000000000000000c0' +       // bytes offset (fixed)
                '0000000000000000000000000000000000000000000000000000000000000001' +       // payerIsUser=true
                '0000000000000000000000000000000000000000000000000000000000000000' +       // padding
                '0000000000000000000000000000000000000000000000000000000000000029' +       // bytes length (41)
                'c316c8252b5f2176d0135ebb0999e99296998f2e016ea1ffcbd7f5d210db07d9e773862b0512fa219b' + // route bytes (stable=true)
                '0000000000000000000000000000000000000000000000000000000000000000';      // padding
            
            const inputs = ['0x' + template];

            let swapData = {
                commands: '0x08',
                inputs,
                value: 0
            };

            // Execute swap
            return await this.executeSwap(privateKey, swapData);

        } catch (error) {
            console.log(`❌ USDC->SUPR swap error: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    // Perform SUPR -> USDC swap (optimized for large amounts)
    async swapSUPRToUSDC(privateKey, amount, minAmountOut = null) {
        try {
            const wallet = new ethers.Wallet(privateKey, this.provider);
            
            // Get SUPR balance
            const suprBalance = await this.getTokenBalance(wallet.address, TOKENS.SUPR);
            if (!suprBalance) {
                return { success: false, error: 'Failed to get SUPR balance' };
            }

            console.log(`💰 SUPR Balance: ${suprBalance.formatted} ${suprBalance.symbol}`);
            console.log(`🔄 Swapping ${amount.toLocaleString()} SUPR to USDC...`);

            // Parse amount
            const amountIn = ethers.parseUnits(amount.toString(), suprBalance.decimals);
            
            // Check if wallet has enough SUPR
            if (amountIn > suprBalance.raw) {
                return { success: false, error: `Insufficient SUPR balance. Need ${amount.toLocaleString()} SUPR, have ${suprBalance.formatted} SUPR` };
            }

            // Approve SUPR ให้ PERMIT2 (เพราะ payerIsUser = true)
            const spenderForApproval = this.permit2Address;
            const approved = await this.checkAndApproveToken(
                wallet, 
                TOKENS.SUPR, 
                spenderForApproval, 
                ethers.MaxUint256 // Approve maximum amount
            );

            if (!approved) {
                return { success: false, error: 'Token approval failed' };
            }

            // Calculate minOut using SUPR_PRICE (optimized for large amounts)
            // SUPR_PRICE = 434.46 means 1 USD = 434.46 SUPR
            // So 1 SUPR = 1/434.46 USD = 1/434.46 USDC
            const suprPrice = parseFloat(process.env.SUPR_PRICE || '434.46');
            const suprToUsdcRate = 1 / suprPrice; // 1 SUPR = 1/434.46 USDC
            const slippage = 0.001; // 0.1% slippage for maximum efficiency
            
            const expectedUsdcOut = Number(ethers.formatUnits(amountIn, 18)) * suprToUsdcRate;
            const minOutWithSlippage = expectedUsdcOut * (1 - slippage);
            
            // Ensure minimum precision and avoid zero minOut
            const minOutFixed = Math.max(minOutWithSlippage, 0.000001); // Minimum 1 wei
            const minOut = ethers.parseUnits(minOutFixed.toFixed(6), 6);

            console.log(`💱 SUPR->USDC Rate: ${suprToUsdcRate.toFixed(6)}`);
            console.log(`💰 Expected USDC out: ${expectedUsdcOut.toFixed(6)}`);
            console.log(`🎯 Min USDC out (0.1% slippage): ${minOutFixed.toFixed(6)}`);

            // Debug logging
            console.log(`🔍 DEBUG - Wallet: ${wallet.address}`);
            console.log(`🔍 DEBUG - AmountIn: ${amountIn.toString()} (${ethers.formatUnits(amountIn, 18)} SUPR)`);
            console.log(`🔍 DEBUG - MinOut: ${minOut.toString()} (${ethers.formatUnits(minOut, 6)} USDC)`);
            
            // Use proper ABI encoding for SUPR->USDC swap
            const routeBytes = this.createV2RouteBytes(TOKENS.SUPR, TOKENS.USDC, true); // SUPR -> USDC, stable=true
            
            console.log(`🔍 DEBUG - Route bytes (stable=true): ${routeBytes}`);
            
            // Encode parameters using proper ABI encoding
            const inputs = [
                ethers.AbiCoder.defaultAbiCoder().encode(
                    ["address", "uint256", "uint256", "bytes", "bool"],
                    [
                        wallet.address, // recipient
                        amountIn, // amountIn
                        minOut, // minAmountOut
                        routeBytes, // route bytes
                        true // payerIsUser
                    ]
                )
            ];

            let swapData = {
                commands: '0x08',
                inputs,
                value: 0
            };

            // Execute swap
            return await this.executeSwap(privateKey, swapData);

        } catch (error) {
            console.log(`❌ SUPR->USDC swap error: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    // Perform round trip: USDC -> SUPR -> USDC
    async swapRoundTrip(privateKey, initialAmount) {
        try {
            console.log('🔄 Starting round trip: USDC -> SUPR -> USDC');
            
            // Step 1: USDC -> SUPR
            console.log('\n📤 Step 1: USDC -> SUPR');
            const step1Result = await this.swapUSDCToSUPR(privateKey, initialAmount);
            
            if (!step1Result.success) {
                return { success: false, error: `Step 1 failed: ${step1Result.error}` };
            }

            console.log('✅ Step 1 completed');
            
            // Wait a bit for the transaction to settle
            console.log('⏳ Waiting 10 seconds before step 2...');
            await new Promise(resolve => setTimeout(resolve, 10000));

            // Step 2: Get SUPR balance and swap back to USDC
            console.log('\n📥 Step 2: SUPR -> USDC');
            const wallet = new ethers.Wallet(privateKey, this.provider);
            const suprBalance = await this.getTokenBalance(wallet.address, TOKENS.SUPR);
            
            if (!suprBalance || suprBalance.raw === 0n) {
                return { success: false, error: 'No SUPR balance found for step 2' };
            }

            console.log(`💰 Available SUPR for step 2: ${suprBalance.formatted} ${suprBalance.symbol}`);
            
            // Swap all SUPR back to USDC
            const step2Result = await this.swapSUPRToUSDC(privateKey, suprBalance.formatted);
            
            if (!step2Result.success) {
                return { success: false, error: `Step 2 failed: ${step2Result.error}` };
            }

            console.log('✅ Step 2 completed');
            console.log('🎉 Round trip completed successfully!');

            return {
                success: true,
                step1: step1Result,
                step2: step2Result
            };

        } catch (error) {
            console.log(`❌ Round trip error: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    // Perform multiple round trips with loop
    async swapMultipleRounds(privateKey, initialAmount, numberOfRounds = 1, delayBetweenRounds = 30000) {
        const results = {
            totalRounds: numberOfRounds,
            completedRounds: 0,
            successfulRounds: 0,
            failedRounds: 0,
            rounds: [],
            summary: {}
        };

        console.log(`🔄 Starting ${numberOfRounds} round trip(s): USDC -> SUPR -> USDC`);
        console.log(`⏰ Delay between rounds: ${delayBetweenRounds / 1000} seconds\n`);

        const wallet = new ethers.Wallet(privateKey, this.provider);
        
        // Get initial balance
        const initialBalance = await this.getTokenBalance(wallet.address, TOKENS.USDC);
        if (initialBalance) {
            console.log(`💰 Initial USDC balance: ${initialBalance.formatted} ${initialBalance.symbol}`);
        }

        for (let round = 1; round <= numberOfRounds; round++) {
            console.log(`\n🔄 ========== ROUND ${round}/${numberOfRounds} ==========`);
            
            try {
                // Use initial amount for first round, then check balance for subsequent rounds
                let amountToUse = initialAmount;
                
                if (round > 1) {
                    const currentBalance = await this.getTokenBalance(wallet.address, TOKENS.USDC);
                    if (!currentBalance || parseFloat(currentBalance.formatted) < initialAmount) {
                        console.log(`⚠️  Insufficient USDC for round ${round}. Available: ${currentBalance?.formatted || '0'} USDC`);
                        
                        // Try to use available balance
                        if (currentBalance && parseFloat(currentBalance.formatted) > 0.1) {
                            amountToUse = Math.floor(parseFloat(currentBalance.formatted) * 0.9 * 100) / 100; // Use 90% of available, rounded to 2 decimals
                            console.log(`🔄 Using ${amountToUse} USDC instead`);
                        } else {
                            const roundResult = {
                                round: round,
                                success: false,
                                error: 'Insufficient USDC balance',
                                timestamp: new Date().toISOString()
                            };
                            results.rounds.push(roundResult);
                            results.failedRounds++;
                            console.log(`❌ Round ${round} failed: Insufficient balance`);
                            continue;
                        }
                    }
                }
                
                // Execute round trip
                const roundResult = await this.swapRoundTrip(privateKey, amountToUse);
                
                const result = {
                    round: round,
                    success: roundResult.success,
                    amountUsed: amountToUse,
                    step1: roundResult.step1,
                    step2: roundResult.step2,
                    error: roundResult.error,
                    timestamp: new Date().toISOString()
                };
                
                results.rounds.push(result);
                results.completedRounds++;
                
                if (roundResult.success) {
                    results.successfulRounds++;
                    console.log(`✅ Round ${round} completed successfully!`);
                    
                    // Show current balance after round
                    const balanceAfter = await this.getTokenBalance(wallet.address, TOKENS.USDC);
                    if (balanceAfter) {
                        console.log(`💰 USDC balance after round ${round}: ${balanceAfter.formatted} ${balanceAfter.symbol}`);
                    }
                } else {
                    results.failedRounds++;
                    console.log(`❌ Round ${round} failed: ${roundResult.error}`);
                }
                
                // Wait between rounds (except for the last one)
                if (round < numberOfRounds && delayBetweenRounds > 0) {
                    console.log(`⏳ Waiting ${delayBetweenRounds / 1000} seconds before next round...`);
                    await new Promise(resolve => setTimeout(resolve, delayBetweenRounds));
                }
                
            } catch (error) {
                const roundResult = {
                    round: round,
                    success: false,
                    error: error.message,
                    timestamp: new Date().toISOString()
                };
                results.rounds.push(roundResult);
                results.failedRounds++;
                results.completedRounds++;
                console.log(`❌ Round ${round} error: ${error.message}`);
            }
        }

        // Final balance
        const finalBalance = await this.getTokenBalance(wallet.address, TOKENS.USDC);
        
        // Calculate summary
        results.summary = {
            initialBalance: initialBalance?.formatted || '0',
            finalBalance: finalBalance?.formatted || '0',
            balanceChange: finalBalance ? 
                (parseFloat(finalBalance.formatted) - parseFloat(initialBalance?.formatted || '0')).toFixed(6) : '0',
            successRate: `${((results.successfulRounds / numberOfRounds) * 100).toFixed(1)}%`,
            totalGasUsed: results.rounds.reduce((total, round) => {
                const gas1 = round.step1?.gasUsed ? parseInt(round.step1.gasUsed) : 0;
                const gas2 = round.step2?.gasUsed ? parseInt(round.step2.gasUsed) : 0;
                return total + gas1 + gas2;
            }, 0).toString()
        };

        // Print final summary
        console.log(`\n🏁 ===== FINAL SUMMARY =====`);
        console.log(`🔄 Total rounds: ${numberOfRounds}`);
        console.log(`✅ Successful rounds: ${results.successfulRounds}`);
        console.log(`❌ Failed rounds: ${results.failedRounds}`);
        console.log(`📈 Success rate: ${results.summary.successRate}`);
        console.log(`💰 Initial balance: ${results.summary.initialBalance} USDC`);
        console.log(`💰 Final balance: ${results.summary.finalBalance} USDC`);
        console.log(`📊 Balance change: ${results.summary.balanceChange} USDC`);
        console.log(`⛽ Total gas used: ${results.summary.totalGasUsed}`);

        return results;
    }

    // Get random amount between min and max
    getRandomAmount(min, max, decimals = 6) {
        const minNum = parseFloat(min);
        const maxNum = parseFloat(max);
        const random = Math.random() * (maxNum - minNum) + minNum;
        return parseFloat(random.toFixed(decimals));
    }

    // Check if wallet has sufficient USDC for ARB bridge
    async checkUSDCForARBBridge(walletAddress, requiredAmount) {
        try {
            const usdcBalance = await this.getTokenBalance(walletAddress, TOKENS.USDC);
            if (!usdcBalance) {
                return { success: false, error: 'Failed to get USDC balance' };
            }

            const balanceNum = parseFloat(usdcBalance.formatted);
            const requiredNum = parseFloat(requiredAmount);

            if (balanceNum < requiredNum) {
                return {
                    success: false,
                    error: `Insufficient USDC balance. Need ${requiredNum} USDC, have ${balanceNum} USDC`,
                    balance: balanceNum,
                    required: requiredNum
                };
            }

            return {
                success: true,
                balance: balanceNum,
                available: balanceNum - requiredNum
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    // Get optimal USDC amount for ARB bridge (considering gas fees)
    async getOptimalUSDCAmount(walletAddress, maxPercentage = 95) {
        try {
            const usdcBalance = await this.getTokenBalance(walletAddress, TOKENS.USDC);
            if (!usdcBalance) {
                return { success: false, error: 'Failed to get USDC balance' };
            }

            const balanceNum = parseFloat(usdcBalance.formatted);
            const optimalAmount = balanceNum * (maxPercentage / 100);
            
            // Ensure minimum amount for bridge
            const minBridgeAmount = 1.0; // Minimum 1 USDC for bridge
            const finalAmount = Math.max(optimalAmount, minBridgeAmount);

            return {
                success: true,
                amount: finalAmount,
                originalBalance: balanceNum,
                percentage: maxPercentage
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    // Get percentage of balance
    async getPercentageAmount(walletAddress, tokenAddress, percentage) {
        try {
            const balance = await this.getTokenBalance(walletAddress, tokenAddress);
            if (!balance) return null;

            const balanceNum = parseFloat(balance.formatted);
            const amount = (balanceNum * percentage) / 100;
            return parseFloat(amount.toFixed(6));
        } catch (error) {
            console.log(`❌ Error calculating percentage amount: ${error.message}`);
            return null;
        }
    }
}

module.exports = SwapManager;
