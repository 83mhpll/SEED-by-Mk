const { ethers } = require('ethers');
const { createProvider } = require('../configs/chain.js');

class PriceFetcher {
    constructor() {
        this.provider = null;
        this.lastUpdate = null;
        this.cachedPrice = null;
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes cache
    }

    async initialize() {
        try {
            this.provider = await createProvider('SEED');
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize PriceFetcher:', error.message);
            return false;
        }
    }

    // Get SUPR price from multiple sources
    async getSUPRPrice() {
        try {
            // Check cache first
            if (this.cachedPrice && this.lastUpdate && 
                (Date.now() - this.lastUpdate) < this.cacheTimeout) {
                console.log(`💰 Using cached SUPR price: $${this.cachedPrice}`);
                return this.cachedPrice;
            }

            console.log('🔄 Fetching SUPR price...');
            
            // Try multiple price sources
            const priceSources = [
                () => this.getPriceFromDexScreener(),
                () => this.getPriceFromCoinGecko(),
                () => this.getPriceFromUniswap(),
                () => this.getPriceFromChainlink()
            ];

            for (const source of priceSources) {
                try {
                    const price = await source();
                    if (price && price > 0) {
                        this.cachedPrice = price;
                        this.lastUpdate = Date.now();
                        console.log(`✅ SUPR price updated: $${price}`);
                        return price;
                    }
                } catch (error) {
                    console.log(`⚠️ Price source failed: ${error.message}`);
                }
            }

            // Fallback to cached price or default
            if (this.cachedPrice) {
                console.log(`⚠️ Using cached SUPR price: $${this.cachedPrice}`);
                return this.cachedPrice;
            }

            console.log('⚠️ Using default SUPR price: $434.46');
            return 434.46;

        } catch (error) {
            console.error('❌ Error fetching SUPR price:', error.message);
            return this.cachedPrice || 434.46;
        }
    }

    // Get price from DexScreener API
    async getPriceFromDexScreener() {
        try {
            const response = await fetch('https://api.dexscreener.com/latest/dex/tokens/0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B');
            const data = await response.json();
            
            if (data.pairs && data.pairs.length > 0) {
                const pair = data.pairs[0];
                const price = parseFloat(pair.priceUsd);
                if (price > 0) {
                    console.log(`📊 DexScreener SUPR price: $${price}`);
                    return price;
                }
            }
            throw new Error('No valid price from DexScreener');
        } catch (error) {
            throw new Error(`DexScreener: ${error.message}`);
        }
    }

    // Get price from CoinGecko API
    async getPriceFromCoinGecko() {
        try {
            const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=superseed&vs_currencies=usd');
            const data = await response.json();
            
            if (data.superseed && data.superseed.usd) {
                const price = data.superseed.usd;
                console.log(`📊 CoinGecko SUPR price: $${price}`);
                return price;
            }
            throw new Error('No SUPR price from CoinGecko');
        } catch (error) {
            throw new Error(`CoinGecko: ${error.message}`);
        }
    }

    // Get price from Uniswap V3 pool
    async getPriceFromUniswap() {
        try {
            if (!this.provider) {
                await this.initialize();
            }

            // SUPR/USDC pool address on SEED network
            const poolAddress = '0x269f196191bd454bD6A4802b194091cA22e5f449';
            const poolABI = [
                "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)",
                "function token0() view returns (address)",
                "function token1() view returns (address)"
            ];

            const pool = new ethers.Contract(poolAddress, poolABI, this.provider);
            const slot0 = await pool.slot0();
            const token0 = await pool.token0();
            const token1 = await pool.token1();

            // Calculate price from sqrtPriceX96
            const sqrtPriceX96 = slot0.sqrtPriceX96;
            const price = (Number(sqrtPriceX96) / (2 ** 96)) ** 2;

            // Adjust for token decimals (assuming 18 decimals for both)
            const adjustedPrice = price * (10 ** 18) / (10 ** 6); // USDC has 6 decimals

            if (adjustedPrice > 0) {
                console.log(`📊 Uniswap SUPR price: $${adjustedPrice.toFixed(2)}`);
                return adjustedPrice;
            }
            throw new Error('Invalid price from Uniswap');
        } catch (error) {
            throw new Error(`Uniswap: ${error.message}`);
        }
    }

    // Get price from Chainlink (if available)
    async getPriceFromChainlink() {
        try {
            if (!this.provider) {
                await this.initialize();
            }

            // Chainlink price feed for SUPR/USD (if available)
            const priceFeedAddress = '0x0000000000000000000000000000000000000000'; // Replace with actual address
            const priceFeedABI = [
                "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)"
            ];

            const priceFeed = new ethers.Contract(priceFeedAddress, priceFeedABI, this.provider);
            const roundData = await priceFeed.latestRoundData();
            
            const price = Number(roundData.answer) / (10 ** 8); // Chainlink uses 8 decimals
            
            if (price > 0) {
                console.log(`📊 Chainlink SUPR price: $${price}`);
                return price;
            }
            throw new Error('No price from Chainlink');
        } catch (error) {
            throw new Error(`Chainlink: ${error.message}`);
        }
    }

    // Force refresh price
    async refreshPrice() {
        this.cachedPrice = null;
        this.lastUpdate = null;
        return await this.getSUPRPrice();
    }

    // Get price with fallback
    async getPriceWithFallback() {
        try {
            const price = await this.getSUPRPrice();
            return price;
        } catch (error) {
            console.log(`⚠️ Price fetch failed, using fallback: $434.46`);
            return 434.46;
        }
    }
}

module.exports = { PriceFetcher };
