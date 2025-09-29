const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static('public'));

// Dashboard route
app.get('/', (req, res) => {
    const html = `
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SUPR Auto Swap Dashboard</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
        }
        
        .header {
            text-align: center;
            color: white;
            margin-bottom: 30px;
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 10px;
            text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
        }
        
        .header p {
            font-size: 1.2rem;
            opacity: 0.9;
        }
        
        .dashboard {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        
        .card {
            background: white;
            border-radius: 15px;
            padding: 25px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
            transition: transform 0.3s ease;
        }
        
        .card:hover {
            transform: translateY(-5px);
        }
        
        .card h3 {
            color: #333;
            margin-bottom: 15px;
            font-size: 1.3rem;
            border-bottom: 2px solid #667eea;
            padding-bottom: 10px;
        }
        
        .stat-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px 0;
            border-bottom: 1px solid #eee;
        }
        
        .stat-item:last-child {
            border-bottom: none;
        }
        
        .stat-label {
            font-weight: 600;
            color: #555;
        }
        
        .stat-value {
            font-weight: bold;
            color: #667eea;
        }
        
        .gas-settings {
            background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
            color: white;
        }
        
        .gas-settings h3 {
            color: white;
            border-bottom-color: white;
        }
        
        .gas-settings .stat-label {
            color: rgba(255,255,255,0.9);
        }
        
        .gas-settings .stat-value {
            color: white;
        }
        
        .status-indicator {
            display: inline-block;
            width: 12px;
            height: 12px;
            border-radius: 50%;
            margin-right: 8px;
        }
        
        .status-running {
            background-color: #4CAF50;
            animation: pulse 2s infinite;
        }
        
        .status-stopped {
            background-color: #f44336;
        }
        
        @keyframes pulse {
            0% { opacity: 1; }
            50% { opacity: 0.5; }
            100% { opacity: 1; }
        }
        
        .wallet-list {
            max-height: 300px;
            overflow-y: auto;
        }
        
        .wallet-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 0;
            border-bottom: 1px solid #eee;
            font-size: 0.9rem;
        }
        
        .wallet-address {
            font-family: monospace;
            color: #666;
        }
        
        .wallet-balance {
            font-weight: bold;
            color: #4CAF50;
        }
        
        .refresh-btn {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 25px;
            cursor: pointer;
            font-size: 1rem;
            font-weight: bold;
            transition: all 0.3s ease;
            margin: 20px auto;
            display: block;
        }
        
        .refresh-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        }
        
        .footer {
            text-align: center;
            color: white;
            margin-top: 30px;
            opacity: 0.8;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🚀 SUPR Auto Swap Dashboard</h1>
            <p>Real-time monitoring and gas optimization</p>
        </div>
        
        <div class="dashboard">
            <!-- System Status -->
            <div class="card">
                <h3>📊 System Status</h3>
                <div class="stat-item">
                    <span class="stat-label">Status:</span>
                    <span class="stat-value">
                        <span class="status-indicator status-running"></span>
                        Running
                    </span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Monitoring Wallets:</span>
                    <span class="stat-value">2</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Foundation Wallets:</span>
                    <span class="stat-value">5</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Swap Amount:</span>
                    <span class="stat-value">250,000 SUPR</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Swap Rounds:</span>
                    <span class="stat-value">10</span>
                </div>
            </div>
            
            <!-- Gas Settings -->
            <div class="card gas-settings">
                <h3>⛽ Gas Settings (Maximum Savings)</h3>
                <div class="stat-item">
                    <span class="stat-label">Max Gas Price:</span>
                    <span class="stat-value">0.002 gwei</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Gas Multiplier:</span>
                    <span class="stat-value">1.02x</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Swap Gas Limit:</span>
                    <span class="stat-value">150,000</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Approve Gas Limit:</span>
                    <span class="stat-value">45,000</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Min Gas Price:</span>
                    <span class="stat-value">0.0002 gwei</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Priority Fee:</span>
                    <span class="stat-value">0.00005 gwei</span>
                </div>
            </div>
            
            <!-- Statistics -->
            <div class="card">
                <h3>📈 Statistics</h3>
                <div class="stat-item">
                    <span class="stat-label">Total Swaps:</span>
                    <span class="stat-value">0</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Successful:</span>
                    <span class="stat-value">0</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Failed:</span>
                    <span class="stat-value">0</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Total Swapped:</span>
                    <span class="stat-value">0 SUPR</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Completed Rounds:</span>
                    <span class="stat-value">0/10</span>
                </div>
            </div>
            
            <!-- Cost Analysis -->
            <div class="card">
                <h3>💰 Cost Analysis</h3>
                <div class="stat-item">
                    <span class="stat-label">Total Gas Cost (ETH):</span>
                    <span class="stat-value">0.00000000</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Total Gas Cost (USD):</span>
                    <span class="stat-value">$0.00</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Total Gas Cost (THB):</span>
                    <span class="stat-value">฿0.00</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Avg Cost per Swap:</span>
                    <span class="stat-value">$0.00</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Savings vs Standard:</span>
                    <span class="stat-value">70-80%</span>
                </div>
            </div>
            
            <!-- User Wallets -->
            <div class="card">
                <h3>👛 User Wallets</h3>
                <div class="wallet-list">
                    <div class="wallet-item">
                        <span class="wallet-address">0xa0219D57eC9Ab85852acc317C19b79213053Ab5D</span>
                        <span class="wallet-balance">0 SUPR</span>
                    </div>
                    <div class="wallet-item">
                        <span class="wallet-address">0xadbA787A3Dc59139C02516ECA5C5863E7D05Ac6F</span>
                        <span class="wallet-balance">0 SUPR</span>
                    </div>
                </div>
            </div>
            
            <!-- Foundation Wallets -->
            <div class="card">
                <h3>🏛️ Foundation Wallets</h3>
                <div class="wallet-list">
                    <div class="wallet-item">
                        <span class="wallet-address">0x42e63199fED0e51122603Ac5251FB30E7b289267</span>
                        <span class="wallet-balance">Monitoring</span>
                    </div>
                    <div class="wallet-item">
                        <span class="wallet-address">0x7e1E224F3C2FB7bf4fe29A5c753B3ce7786C479d</span>
                        <span class="wallet-balance">Monitoring</span>
                    </div>
                    <div class="wallet-item">
                        <span class="wallet-address">0x3fdd95694f5984b8b4ABF7A8BCa714affBB42C39</span>
                        <span class="wallet-balance">Monitoring</span>
                    </div>
                    <div class="wallet-item">
                        <span class="wallet-address">0xb4f56De99C3c00b1F99118dc5A288eDeA7f31504</span>
                        <span class="wallet-balance">Monitoring</span>
                    </div>
                    <div class="wallet-item">
                        <span class="wallet-address">0x3fdd95694f5984b8b4ABF7A8BCa714affBB42C39</span>
                        <span class="wallet-balance">Monitoring</span>
                    </div>
                </div>
            </div>
        </div>
        
        <button class="refresh-btn" onclick="location.reload()">🔄 Refresh Data</button>
        
        <div class="footer">
            <p>🚀 SUPR Auto Swap System | Maximum Gas Savings | Real-time Monitoring</p>
        </div>
    </div>
    
    <script>
        // Auto-refresh every 5 seconds
        setInterval(() => {
            location.reload();
        }, 5000);
        
        // Add some dynamic effects
        document.addEventListener('DOMContentLoaded', function() {
            const cards = document.querySelectorAll('.card');
            cards.forEach((card, index) => {
                card.style.animationDelay = `${index * 0.1}s`;
                card.style.animation = 'fadeInUp 0.6s ease forwards';
            });
        });
        
        // Add CSS animation
        const style = document.createElement('style');
        style.textContent = \`
            @keyframes fadeInUp {
                from {
                    opacity: 0;
                    transform: translateY(30px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }
        \`;
        document.head.appendChild(style);
    </script>
</body>
</html>
    `;
    
    res.send(html);
});

// API endpoint for real-time data
app.get('/api/status', (req, res) => {
    // This would connect to your auto swap system
    // For now, return mock data
    res.json({
        status: 'running',
        wallets: 2,
        foundationWallets: 5,
        totalSwaps: 0,
        successfulSwaps: 0,
        failedSwaps: 0,
        totalSwapped: 0,
        completedRounds: 0,
        gasSettings: {
            maxGasPrice: '0.002',
            gasMultiplier: '1.02',
            swapGasLimit: 150000,
            approveGasLimit: 45000,
            minGasPrice: '0.0002',
            priorityFee: '0.00005'
        },
        costAnalysis: {
            totalGasCostEth: '0.00000000',
            totalGasCostUsd: '0.00',
            totalGasCostThb: '0.00',
            avgCostPerSwap: '0.00',
            savings: '70-80%'
        }
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Dashboard running at http://localhost:${PORT}`);
    console.log('📊 Real-time monitoring enabled');
    console.log('⛽ Gas optimization: Maximum Savings');
    console.log('🔄 Auto-refresh: Every 5 seconds');
});

module.exports = app;
