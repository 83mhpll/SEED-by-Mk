const express = require('express');
const path = require('path');
const fs = require('fs');
const AutoSwapMonitor = require('./auto_swap_monitor');

class MonitoringDashboard {
    constructor() {
        this.app = express();
        this.port = process.env.DASHBOARD_PORT || 3000;
        this.monitor = null;
        this.stats = {
            startTime: null,
            totalChecks: 0,
            totalSwaps: 0,
            successfulSwaps: 0,
            failedSwaps: 0,
            totalSwapped: 0,
            wallets: [],
            recentSwaps: [],
            errors: []
        };
    }

    async initialize() {
        try {
            console.log('🚀 Initializing Monitoring Dashboard...');
            
            // Initialize monitor
            this.monitor = new AutoSwapMonitor();
            const initialized = await this.monitor.initialize();
            
            if (!initialized) {
                throw new Error('Failed to initialize monitor');
            }
            
            // Setup Express app
            this.setupExpress();
            
            console.log('✅ Monitoring Dashboard initialized successfully!');
            return true;
        } catch (error) {
            console.error('❌ Failed to initialize dashboard:', error.message);
            return false;
        }
    }

    setupExpress() {
        // Middleware
        this.app.use(express.json());
        this.app.use(express.static(path.join(__dirname, 'public')));
        
        // Routes
        this.app.get('/', (req, res) => {
            res.send(this.getDashboardHTML());
        });
        
        this.app.get('/api/stats', (req, res) => {
            res.json(this.getStats());
        });
        
        this.app.get('/api/wallets', (req, res) => {
            res.json(this.getWallets());
        });
        
        this.app.get('/api/swaps', (req, res) => {
            res.json(this.getRecentSwaps());
        });
        
        this.app.get('/api/errors', (req, res) => {
            res.json(this.getErrors());
        });
        
        this.app.post('/api/start', (req, res) => {
            this.startMonitoring();
            res.json({ success: true, message: 'Monitoring started' });
        });
        
        this.app.post('/api/stop', (req, res) => {
            this.stopMonitoring();
            res.json({ success: true, message: 'Monitoring stopped' });
        });
        
        this.app.post('/api/restart', (req, res) => {
            this.restartMonitoring();
            res.json({ success: true, message: 'Monitoring restarted' });
        });
    }

    getDashboardHTML() {
        return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SUPR Auto Swap Monitor Dashboard</title>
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
            color: #333;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }
        
        .header {
            text-align: center;
            margin-bottom: 30px;
            color: white;
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 10px;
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
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            transition: transform 0.3s ease;
        }
        
        .card:hover {
            transform: translateY(-5px);
        }
        
        .card h3 {
            color: #667eea;
            margin-bottom: 15px;
            font-size: 1.3rem;
        }
        
        .stat {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px 0;
            border-bottom: 1px solid #eee;
        }
        
        .stat:last-child {
            border-bottom: none;
        }
        
        .stat-label {
            font-weight: 500;
            color: #666;
        }
        
        .stat-value {
            font-weight: bold;
            color: #333;
        }
        
        .status {
            display: inline-block;
            padding: 5px 15px;
            border-radius: 20px;
            font-size: 0.9rem;
            font-weight: bold;
        }
        
        .status.running {
            background: #d4edda;
            color: #155724;
        }
        
        .status.stopped {
            background: #f8d7da;
            color: #721c24;
        }
        
        .controls {
            display: flex;
            gap: 15px;
            justify-content: center;
            margin-bottom: 30px;
        }
        
        .btn {
            padding: 12px 25px;
            border: none;
            border-radius: 25px;
            cursor: pointer;
            font-size: 1rem;
            font-weight: bold;
            transition: all 0.3s ease;
        }
        
        .btn-primary {
            background: #667eea;
            color: white;
        }
        
        .btn-primary:hover {
            background: #5a6fd8;
            transform: translateY(-2px);
        }
        
        .btn-danger {
            background: #dc3545;
            color: white;
        }
        
        .btn-danger:hover {
            background: #c82333;
            transform: translateY(-2px);
        }
        
        .btn-warning {
            background: #ffc107;
            color: #212529;
        }
        
        .btn-warning:hover {
            background: #e0a800;
            transform: translateY(-2px);
        }
        
        .wallets-table {
            background: white;
            border-radius: 15px;
            padding: 25px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            margin-bottom: 30px;
        }
        
        .wallets-table h3 {
            color: #667eea;
            margin-bottom: 20px;
            font-size: 1.3rem;
        }
        
        .table {
            width: 100%;
            border-collapse: collapse;
        }
        
        .table th,
        .table td {
            padding: 12px;
            text-align: left;
            border-bottom: 1px solid #eee;
        }
        
        .table th {
            background: #f8f9fa;
            font-weight: bold;
            color: #667eea;
        }
        
        .table tr:hover {
            background: #f8f9fa;
        }
        
        .loading {
            text-align: center;
            padding: 20px;
            color: #666;
        }
        
        .error {
            background: #f8d7da;
            color: #721c24;
            padding: 15px;
            border-radius: 10px;
            margin: 10px 0;
        }
        
        .success {
            background: #d4edda;
            color: #155724;
            padding: 15px;
            border-radius: 10px;
            margin: 10px 0;
        }
        
        .refresh-btn {
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: #667eea;
            color: white;
            border: none;
            border-radius: 50%;
            width: 60px;
            height: 60px;
            font-size: 1.5rem;
            cursor: pointer;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
            transition: all 0.3s ease;
        }
        
        .refresh-btn:hover {
            background: #5a6fd8;
            transform: scale(1.1);
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🚀 SUPR Auto Swap Monitor</h1>
            <p>Real-time monitoring and control dashboard</p>
        </div>
        
        <div class="controls">
            <button class="btn btn-primary" onclick="startMonitoring()">▶️ Start</button>
            <button class="btn btn-danger" onclick="stopMonitoring()">⏹️ Stop</button>
            <button class="btn btn-warning" onclick="restartMonitoring()">🔄 Restart</button>
        </div>
        
        <div class="dashboard">
            <div class="card">
                <h3>📊 Statistics</h3>
                <div class="stat">
                    <span class="stat-label">Status:</span>
                    <span class="stat-value" id="status">Loading...</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Total Checks:</span>
                    <span class="stat-value" id="totalChecks">0</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Total Swaps:</span>
                    <span class="stat-value" id="totalSwaps">0</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Successful:</span>
                    <span class="stat-value" id="successfulSwaps">0</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Failed:</span>
                    <span class="stat-value" id="failedSwaps">0</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Total Swapped:</span>
                    <span class="stat-value" id="totalSwapped">0 SUPR</span>
                </div>
            </div>
            
            <div class="card">
                <h3>⏱️ Timing</h3>
                <div class="stat">
                    <span class="stat-label">Start Time:</span>
                    <span class="stat-value" id="startTime">-</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Last Check:</span>
                    <span class="stat-value" id="lastCheck">-</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Duration:</span>
                    <span class="stat-value" id="duration">-</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Check Interval:</span>
                    <span class="stat-value" id="checkInterval">-</span>
                </div>
            </div>
            
            <div class="card">
                <h3>👛 Wallets</h3>
                <div class="stat">
                    <span class="stat-label">Total Wallets:</span>
                    <span class="stat-value" id="totalWallets">0</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Active Wallets:</span>
                    <span class="stat-value" id="activeWallets">0</span>
                </div>
                <div class="stat">
                    <span class="stat-label">Success Rate:</span>
                    <span class="stat-value" id="successRate">0%</span>
                </div>
            </div>
        </div>
        
        <div class="wallets-table">
            <h3>👛 Wallet Status</h3>
            <table class="table">
                <thead>
                    <tr>
                        <th>Address</th>
                        <th>Balance</th>
                        <th>Status</th>
                        <th>Last Check</th>
                    </tr>
                </thead>
                <tbody id="walletsTable">
                    <tr>
                        <td colspan="4" class="loading">Loading wallets...</td>
                    </tr>
                </tbody>
            </table>
        </div>
        
        <div class="wallets-table">
            <h3>🔄 Recent Swaps</h3>
            <table class="table">
                <thead>
                    <tr>
                        <th>Wallet</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Time</th>
                    </tr>
                </thead>
                <tbody id="swapsTable">
                    <tr>
                        <td colspan="4" class="loading">Loading swaps...</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
    
    <button class="refresh-btn" onclick="refreshData()">🔄</button>
    
    <script>
        let refreshInterval;
        
        async function fetchData() {
            try {
                const [stats, wallets, swaps] = await Promise.all([
                    fetch('/api/stats').then(r => r.json()),
                    fetch('/api/wallets').then(r => r.json()),
                    fetch('/api/swaps').then(r => r.json())
                ]);
                
                updateStats(stats);
                updateWallets(wallets);
                updateSwaps(swaps);
            } catch (error) {
                console.error('Error fetching data:', error);
            }
        }
        
        function updateStats(stats) {
            document.getElementById('status').textContent = stats.isRunning ? 'Running' : 'Stopped';
            document.getElementById('status').className = stats.isRunning ? 'status running' : 'status stopped';
            document.getElementById('totalChecks').textContent = stats.totalChecks || 0;
            document.getElementById('totalSwaps').textContent = stats.totalSwaps || 0;
            document.getElementById('successfulSwaps').textContent = stats.successfulSwaps || 0;
            document.getElementById('failedSwaps').textContent = stats.failedSwaps || 0;
            document.getElementById('totalSwapped').textContent = (stats.totalSwapped || 0).toFixed(2) + ' SUPR';
            document.getElementById('startTime').textContent = stats.startTime || '-';
            document.getElementById('lastCheck').textContent = stats.lastCheck || '-';
            document.getElementById('duration').textContent = stats.duration || '-';
            document.getElementById('checkInterval').textContent = (stats.checkInterval || 0) + 'ms';
            document.getElementById('totalWallets').textContent = stats.totalWallets || 0;
            document.getElementById('activeWallets').textContent = stats.activeWallets || 0;
            document.getElementById('successRate').textContent = (stats.successRate || 0).toFixed(1) + '%';
        }
        
        function updateWallets(wallets) {
            const tbody = document.getElementById('walletsTable');
            tbody.innerHTML = '';
            
            if (wallets.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" class="loading">No wallets found</td></tr>';
                return;
            }
            
            wallets.forEach(wallet => {
                const row = document.createElement('tr');
                row.innerHTML = 
                    '<td>' + wallet.address + '</td>' +
                    '<td>' + (wallet.balance || 0) + ' SUPR</td>' +
                    '<td>' + (wallet.status || 'Unknown') + '</td>' +
                    '<td>' + (wallet.lastCheck || '-') + '</td>';
                tbody.appendChild(row);
            });
        }
        
        function updateSwaps(swaps) {
            const tbody = document.getElementById('swapsTable');
            tbody.innerHTML = '';
            
            if (swaps.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" class="loading">No swaps yet</td></tr>';
                return;
            }
            
            swaps.forEach(swap => {
                const row = document.createElement('tr');
                row.innerHTML = 
                    '<td>' + swap.wallet + '</td>' +
                    '<td>' + (swap.amount || 0) + ' SUPR</td>' +
                    '<td>' + (swap.status || 'Unknown') + '</td>' +
                    '<td>' + (swap.time || '-') + '</td>';
                tbody.appendChild(row);
            });
        }
        
        async function startMonitoring() {
            try {
                const response = await fetch('/api/start', { method: 'POST' });
                const result = await response.json();
                if (result.success) {
                    alert('Monitoring started successfully!');
                    refreshData();
                } else {
                    alert('Failed to start monitoring: ' + result.message);
                }
            } catch (error) {
                alert('Error starting monitoring: ' + error.message);
            }
        }
        
        async function stopMonitoring() {
            try {
                const response = await fetch('/api/stop', { method: 'POST' });
                const result = await response.json();
                if (result.success) {
                    alert('Monitoring stopped successfully!');
                    refreshData();
                } else {
                    alert('Failed to stop monitoring: ' + result.message);
                }
            } catch (error) {
                alert('Error stopping monitoring: ' + error.message);
            }
        }
        
        async function restartMonitoring() {
            try {
                const response = await fetch('/api/restart', { method: 'POST' });
                const result = await response.json();
                if (result.success) {
                    alert('Monitoring restarted successfully!');
                    refreshData();
                } else {
                    alert('Failed to restart monitoring: ' + result.message);
                }
            } catch (error) {
                alert('Error restarting monitoring: ' + error.message);
            }
        }
        
        function refreshData() {
            fetchData();
        }
        
        // Auto-refresh every 5 seconds
        function startAutoRefresh() {
            refreshInterval = setInterval(refreshData, 5000);
        }
        
        function stopAutoRefresh() {
            if (refreshInterval) {
                clearInterval(refreshInterval);
            }
        }
        
        // Start auto-refresh when page loads
        document.addEventListener('DOMContentLoaded', () => {
            refreshData();
            startAutoRefresh();
        });
        
        // Stop auto-refresh when page unloads
        window.addEventListener('beforeunload', stopAutoRefresh);
    </script>
</body>
</html>
        `;
    }

    getStats() {
        return {
            isRunning: this.monitor ? this.monitor.isRunning : false,
            totalChecks: this.stats.totalChecks,
            totalSwaps: this.stats.totalSwaps,
            successfulSwaps: this.stats.successfulSwaps,
            failedSwaps: this.stats.failedSwaps,
            totalSwapped: this.stats.totalSwapped,
            startTime: this.stats.startTime,
            lastCheck: this.stats.lastCheck,
            duration: this.stats.duration,
            checkInterval: this.monitor ? this.monitor.checkInterval : 0,
            totalWallets: this.stats.wallets.length,
            activeWallets: this.stats.wallets.filter(w => w.status === 'active').length,
            successRate: this.stats.totalSwaps > 0 ? (this.stats.successfulSwaps / this.stats.totalSwaps) * 100 : 0
        };
    }

    getWallets() {
        return this.stats.wallets.map(wallet => ({
            address: wallet.address,
            balance: wallet.balance || 0,
            status: wallet.status || 'unknown',
            lastCheck: wallet.lastCheck || '-'
        }));
    }

    getRecentSwaps() {
        return this.stats.recentSwaps.slice(-10).map(swap => ({
            wallet: swap.wallet,
            amount: swap.amount,
            status: swap.status,
            time: swap.time
        }));
    }

    getErrors() {
        return this.stats.errors.slice(-10);
    }

    async startMonitoring() {
        if (this.monitor) {
            await this.monitor.start();
        }
    }

    stopMonitoring() {
        if (this.monitor) {
            this.monitor.stop();
        }
    }

    async restartMonitoring() {
        if (this.monitor) {
            this.monitor.stop();
            await new Promise(resolve => setTimeout(resolve, 1000));
            await this.monitor.start();
        }
    }

    start() {
        this.app.listen(this.port, () => {
            console.log(`🌐 Monitoring Dashboard running on http://localhost:${this.port}`);
            console.log(`📊 Dashboard URL: http://localhost:${this.port}`);
        });
    }
}

// Main execution
async function main() {
    const dashboard = new MonitoringDashboard();
    
    // Initialize dashboard
    const initialized = await dashboard.initialize();
    if (!initialized) {
        console.log('❌ Failed to initialize dashboard');
        return;
    }
    
    // Start dashboard
    dashboard.start();
}

// Run if called directly
if (require.main === module) {
    main().catch(console.error);
}

module.exports = MonitoringDashboard;
