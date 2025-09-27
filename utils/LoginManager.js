const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

class LoginManager {
    constructor() {
        this.authFile = path.join(process.cwd(), 'wallet_auth.json');
        this.authData = this.loadAuthData();
    }

    // Load authentication data from file
    loadAuthData() {
        try {
            if (fs.existsSync(this.authFile)) {
                const data = fs.readFileSync(this.authFile, 'utf8');
                return JSON.parse(data);
            }
        } catch (error) {
            console.log('⚠️ Error loading auth data:', error.message);
        }
        return {};
    }

    // Save authentication data to file
    saveAuthData() {
        try {
            fs.writeFileSync(this.authFile, JSON.stringify(this.authData, null, 2));
            return true;
        } catch (error) {
            console.log('❌ Error saving auth data:', error.message);
            return false;
        }
    }

    // Get authentication info for wallet
    getWalletAuth(walletAddress) {
        const normalizedAddress = walletAddress.toLowerCase();
        return this.authData[normalizedAddress] || null;
    }

    // Save authentication info for wallet
    saveWalletAuth(walletAddress, proxy, jwt, userAgent) {
        const normalizedAddress = walletAddress.toLowerCase();
        this.authData[normalizedAddress] = {
            walletAddress: walletAddress,
            proxy: proxy,
            jwt: jwt,
            userAgent: userAgent,
            loginTime: Date.now(),
            updatedAt: Date.now()
        };
        return this.saveAuthData();
    }

    // Check if JWT is still valid (basic check)
    isJWTValid(jwt) {
        if (!jwt) return false;
        
        try {
            // Basic JWT format check
            const parts = jwt.split('.');
            if (parts.length !== 3) return false;
            
            // Decode payload to check expiration
            const payload = JSON.parse(atob(parts[1]));
            const currentTime = Math.floor(Date.now() / 1000);
            
            // Check if token is expired
            if (payload.exp && payload.exp < currentTime) {
                console.log('🔑 JWT expired');
                return false;
            }
            
            return true;
        } catch (error) {
            console.log('❌ Invalid JWT format:', error.message);
            return false;
        }
    }

    // Get challenge from Superseed API
    async getChallenge(walletAddress, proxy = null) {
        try {
            console.log(`🔑 Getting challenge for wallet ${walletAddress.slice(0, 8)}...`);
            console.log(`🌐 Making request to: https://points-api.superseed.xyz/api/v1/users/login/wallet`);
            console.log(`🔍 Using proxy:`, proxy ? `${proxy.host}:${proxy.port}` : 'Direct connection');
            
            // Add human-like delay before request
            const delay = 1000 + Math.random() * 2000; // 1-3 seconds
            console.log(`⏳ Human delay: ${Math.round(delay)}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
            
            const payload = {
                walletAddress: walletAddress
            };
            console.log(`📦 Payload:`, JSON.stringify(payload, null, 2));

            const response = await this.makeApiRequest(
                'https://points-api.superseed.xyz/api/v1/users/login/wallet',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json, text/plain, */*',
                        'Origin': 'https://seeds.superseed.xyz',
                        'Referer': 'https://seeds.superseed.xyz/',
                        'Authorization': 'Bearer null',
                        'sec-ch-ua': '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
                        'sec-ch-ua-mobile': '?0',
                        'sec-ch-ua-platform': '"Windows"',
                        'sec-fetch-dest': 'empty',
                        'sec-fetch-mode': 'cors',
                        'sec-fetch-site': 'same-site',
                        'dnt': '1'
                    },
                    body: JSON.stringify(payload)
                },
                proxy
            );

            if (response.success && response.data.challenge) {
                console.log(`✅ Challenge received`);
                return response.data.challenge;
            } else {
                console.log(`❌ API Response:`, response);
                throw new Error(`Failed to get challenge from API: ${response.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.log('❌ Error getting challenge:', error.message);
            return null;
        }
    }

    // Sign challenge message with wallet
    async signChallenge(challenge, privateKey) {
        try {
            console.log(`✍️ Signing challenge message...`);
            
            const wallet = new ethers.Wallet(privateKey);
            const signature = await wallet.signMessage(challenge);
            
            console.log(`✅ Message signed successfully`);
            return signature;
        } catch (error) {
            console.log('❌ Error signing challenge:', error.message);
            return null;
        }
    }

    // Submit signature to get JWT
    async submitSignature(challenge, signature, proxy = null) {
        try {
            console.log(`🔐 Submitting signature for authentication...`);
            
            const payload = {
                challenge: challenge,
                signature: signature
            };

            const response = await this.makeApiRequest(
                'https://points-api.superseed.xyz/api/v1/users/login/wallet',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json, text/plain, */*',
                        'Origin': 'https://seeds.superseed.xyz',
                        'Referer': 'https://seeds.superseed.xyz/',
                        'Authorization': 'Bearer null',
                        'sec-ch-ua': '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
                        'sec-ch-ua-mobile': '?0',
                        'sec-ch-ua-platform': '"Windows"',
                        'sec-fetch-dest': 'empty',
                        'sec-fetch-mode': 'cors',
                        'sec-fetch-site': 'same-site',
                        'dnt': '1'
                    },
                    body: JSON.stringify(payload)
                },
                proxy
            );

            if (response.success && response.data.accessToken) {
                console.log(`✅ Authentication successful`);
                return {
                    jwt: response.data.accessToken,
                    userData: response.data
                };
            } else {
                throw new Error('Failed to authenticate with signature');
            }
        } catch (error) {
            console.log('❌ Error submitting signature:', error.message);
            return null;
        }
    }

    // Complete login flow for a wallet
    async loginWallet(walletAddress, privateKey, proxy = null, userAgent = null) {
        try {
            console.log(`\n🔐 === LOGIN PROCESS FOR ${walletAddress.slice(0, 8)}... ===`);
            
            // Check if we already have valid auth
            const existingAuth = this.getWalletAuth(walletAddress);
            if (existingAuth && this.isJWTValid(existingAuth.jwt)) {
                console.log(`✅ Using existing valid JWT for wallet ${walletAddress.slice(0, 8)}...`);
                return existingAuth;
            }

            // Step 1: Get challenge
            const challenge = await this.getChallenge(walletAddress, proxy);
            if (!challenge) {
                throw new Error('Failed to get challenge');
            }

            // Step 2: Sign challenge
            const signature = await this.signChallenge(challenge, privateKey);
            if (!signature) {
                throw new Error('Failed to sign challenge');
            }

            // Step 3: Submit signature and get JWT
            const authResult = await this.submitSignature(challenge, signature, proxy);
            if (!authResult) {
                throw new Error('Failed to get JWT');
            }

            // Step 4: Save authentication data
            const authInfo = {
                walletAddress: walletAddress,
                proxy: proxy,
                jwt: authResult.jwt,
                userAgent: userAgent,
                userData: authResult.userData
            };

            this.saveWalletAuth(walletAddress, proxy, authResult.jwt, userAgent);
            
            console.log(`✅ Login completed for wallet ${walletAddress.slice(0, 8)}...`);
            console.log(`🆔 User ID: ${authResult.userData.id}`);
            console.log(`🎫 Referral Code: ${authResult.userData.referralCode}`);
            
            return authInfo;

        } catch (error) {
            console.log(`❌ Login failed for wallet ${walletAddress.slice(0, 8)}...:`, error.message);
            return null;
        }
    }

    // Make API request with proxy support
    async makeApiRequest(url, options = {}, proxy = null) {
        const fetch = (await import('node-fetch')).default;
        const { HttpsProxyAgent } = require('https-proxy-agent');
        const https = require('https');
        
        try {
            // Add proxy support if provided
            if (proxy) {
                // Use the raw proxy URL directly (it's already properly formatted)
                if (proxy.raw) {
                    options.agent = new HttpsProxyAgent(proxy.raw);
                } else {
                    // Fallback: construct proxy URL
                    let proxyUrl;
                    if (proxy.auth) {
                        proxyUrl = `http://${proxy.auth}@${proxy.host}:${proxy.port}`;
                    } else {
                        proxyUrl = `http://${proxy.host}:${proxy.port}`;
                    }
                    options.agent = new HttpsProxyAgent(proxyUrl);
                }
            }
            
            // Add HTTPS agent to avoid TLS fingerprinting
            if (!options.agent && !proxy) {
                options.agent = new https.Agent({
                    rejectUnauthorized: false,
                    secureProtocol: 'TLSv1_2_method'
                });
            }
            
            // Set default headers to mimic real browser
            options.headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9,th-TH;q=0.8,th;q=0.7',
                'Accept-Encoding': 'gzip, deflate, br, zstd',
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache',
                'Connection': 'keep-alive',
                'Upgrade-Insecure-Requests': '1',
                ...options.headers
            };
            
            const response = await fetch(url, options);
            const responseText = await response.text();
            console.log(`🔍 Raw response (first 200 chars):`, responseText.substring(0, 200));
            
            let data;
            try {
                data = JSON.parse(responseText);
            } catch (parseError) {
                console.log(`❌ JSON Parse Error:`, parseError.message);
                return {
                    success: false,
                    error: `JSON Parse Error: ${parseError.message}`,
                    data: responseText.substring(0, 500)
                };
            }
            
            if (response.ok) {
                return {
                    success: true,
                    data: data
                };
            } else {
                return {
                    success: false,
                    error: `HTTP ${response.status}: ${response.statusText}`,
                    data: data
                };
            }
            
        } catch (error) {
            return {
                success: false,
                error: error.message,
                data: null
            };
        }
    }

    // Display authentication status
    displayAuthStatus() {
        const authCount = Object.keys(this.authData).length;
        console.log(`\n🔐 === AUTHENTICATION STATUS ===`);
        console.log(`📊 Total authenticated wallets: ${authCount}`);
        
        if (authCount > 0) {
            console.log(`📁 Auth file: ${this.authFile}`);
            Object.values(this.authData).forEach((auth, index) => {
                const isValid = this.isJWTValid(auth.jwt);
                console.log(`   ${index + 1}. ${auth.walletAddress.slice(0, 8)}... - ${isValid ? '✅ Valid' : '❌ Expired'}`);
            });
        }
        console.log(`================================\n`);
    }

    // Clear all authentication data
    clearAllAuth() {
        this.authData = {};
        this.saveAuthData();
        console.log(`🧹 All authentication data cleared`);
    }
}

module.exports = LoginManager; 