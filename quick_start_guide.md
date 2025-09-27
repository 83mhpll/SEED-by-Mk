# 🚀 Quick Start Guide - SUPR Auto Swap Monitor

คู่มือเริ่มต้นใช้งานระบบ auto swap $SUPR เป็น USDC อัตโนมัติ

## 📋 Prerequisites

- Node.js >= 18.0.0
- Git
- Private keys ของกระเป๋าที่ต้องการ monitor
- ETH สำหรับ gas fees
- Internet connection

## ⚡ Quick Setup (5 minutes)

### 1. Clone Repository
```bash
git clone https://github.com/yourusername/superseed-auto-swap-monitor.git
cd superseed-auto-swap-monitor
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Setup Environment
```bash
# Copy environment file
cp .env_auto_swap.example .env_auto_swap

# Edit configuration
nano .env_auto_swap
```

### 4. Add Private Keys
```bash
# Create private key file
nano privatekey.txt

# Add your private keys (one per line)
0x1234567890123456789012345678901234567890123456789012345678901234
0xabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd
```

### 5. Test System
```bash
# Run tests
npm test

# Start monitoring
npm start
```

## 🔧 Configuration

### Basic Settings
```env
# Network
SEED_RPC_URL=https://mainnet.superseed.xyz
SEED_CHAIN_ID=5330

# Tokens
SUPR_ADDRESS=0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B
USDC_ADDRESS=0xC316C8252B5F2176d0135Ebb0999E99296998F2e

# Monitoring
CHECK_INTERVAL=30000
MIN_SWAP_AMOUNT=0.1
AUTO_SWAP_ENABLED=true
```

### Notifications
```env
# Discord
DISCORD_WEBHOOK=https://discord.com/api/webhooks/YOUR_WEBHOOK

# Telegram
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN
TELEGRAM_CHAT_ID=YOUR_CHAT_ID

# Webhook
WEBHOOK_URL=https://your-webhook-url.com
```

## 🚀 Usage

### Start Monitoring
```bash
# Basic start
npm start

# Development mode
npm run dev

# With dashboard
npm run dashboard
```

### Access Dashboard
- **URL**: http://localhost:3000
- **Features**: Real-time monitoring, statistics, controls

### N8N Integration
1. Import `n8n_workflow.json` into N8N
2. Configure webhook URLs
3. Activate workflow

## 📊 Monitoring

### Real-time Statistics
```
📊 Auto Swap Monitor Statistics:
⏱️ Duration: 15 minutes
🔍 Total Checks: 30
🔄 Total Swaps: 5
✅ Successful Swaps: 4
❌ Failed Swaps: 1
💰 Total Swapped: 1250.50 SUPR
👛 Monitored Wallets: 10
📈 Success Rate: 80.00%
```

### Notifications
- **Discord**: Real-time swap notifications
- **Telegram**: Mobile notifications
- **Webhook**: Custom integrations

## 🧪 Testing

### Run Tests
```bash
# All tests
npm test

# Specific test
node test_auto_swap.js
```

### Test Results
```
🧪 Testing: Configuration Validation
✅ Configuration Validation passed

🧪 Testing: Wallet Loading
✅ Wallet Loading passed - Loaded 5 wallets

🧪 Testing: Network Connection
✅ Network Connection passed - Connected to SEED network

📊 Test Results:
✅ Passed: 8/8
📈 Success Rate: 100.00%
```

## 🔧 Docker Setup

### Quick Docker Start
```bash
# Build and start
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f
```

### Services
- **Auto Swap Monitor**: Port 3000
- **Dashboard**: Port 3001
- **N8N**: Port 5678
- **Grafana**: Port 3001
- **Prometheus**: Port 9090

## 🚨 Troubleshooting

### Common Issues

#### 1. "No wallets found"
```bash
# Check private key file
ls -la privatekey.txt
cat privatekey.txt
```

#### 2. "Failed to initialize monitor"
```bash
# Check network connection
ping mainnet.superseed.xyz

# Check RPC endpoint
curl -X POST https://mainnet.superseed.xyz \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'
```

#### 3. "Swap failed: Insufficient balance"
```bash
# Check ETH balance
node -e "
const { ethers } = require('ethers');
const provider = new ethers.JsonRpcProvider('https://mainnet.superseed.xyz');
provider.getBalance('YOUR_WALLET_ADDRESS').then(console.log);
"
```

#### 4. "Notification failed"
```bash
# Test Discord webhook
curl -X POST "YOUR_DISCORD_WEBHOOK" \
  -H "Content-Type: application/json" \
  -d '{"content": "Test message"}'

# Test Telegram bot
curl -X POST "https://api.telegram.org/botYOUR_BOT_TOKEN/sendMessage" \
  -H "Content-Type: application/json" \
  -d '{"chat_id": "YOUR_CHAT_ID", "text": "Test message"}'
```

## 📈 Performance

### Recommended Settings
```env
# High-frequency monitoring
CHECK_INTERVAL=15000
MIN_SWAP_AMOUNT=0.1

# Low-frequency monitoring
CHECK_INTERVAL=300000
MIN_SWAP_AMOUNT=1.0
```

### Optimization
- Use SSD storage
- Sufficient RAM (4GB+)
- Stable internet connection
- Monitor system resources

## 🔒 Security

### Best Practices
1. **Private Keys**: Store securely, never commit to git
2. **Environment**: Use `.env` files, never hardcode
3. **Network**: Use secure RPC endpoints
4. **Monitoring**: Regular security audits
5. **Backup**: Regular configuration backups

### Security Checklist
- [ ] Private keys stored securely
- [ ] Environment variables configured
- [ ] RPC endpoints verified
- [ ] Gas limits set appropriately
- [ ] Notifications configured
- [ ] Error handling enabled

## 📚 Advanced Usage

### Custom Configuration
```javascript
const monitor = new AutoSwapMonitor();

// Custom settings
monitor.checkInterval = 10000; // 10 seconds
monitor.minSwapAmount = 0.5;   // 0.5 SUPR minimum
monitor.autoSwapEnabled = true;

// Start monitoring
await monitor.start();
```

### API Integration
```javascript
// Check wallet balance
const balance = await monitor.checkWalletBalance(wallet);

// Perform manual swap
const result = await monitor.performAutoSwap(wallet, amount);

// Send notification
await monitor.sendNotification('success', data);
```

## 🆘 Support

### Documentation
- **README**: `README_AUTO_SWAP.md`
- **N8N Guide**: `n8n_setup_guide.md`
- **API Docs**: Built-in help system

### Community
- **GitHub**: [Issues](https://github.com/yourusername/superseed-auto-swap-monitor/issues)
- **Discord**: [Join Discord](https://discord.gg/your-discord)
- **Telegram**: [Join Telegram](https://t.me/your-telegram)

### Quick Help
```bash
# Show help
node auto_swap_monitor.js --help

# Check status
curl http://localhost:3000/api/stats

# View logs
tail -f auto_swap_monitor.log
```

## 🎯 Next Steps

1. **Configure**: Set up your environment variables
2. **Test**: Run the test suite
3. **Deploy**: Start monitoring
4. **Monitor**: Watch the dashboard
5. **Optimize**: Adjust settings as needed

## 🔗 Links

- **Repository**: https://github.com/yourusername/superseed-auto-swap-monitor
- **Dashboard**: http://localhost:3000
- **N8N**: http://localhost:5678
- **Grafana**: http://localhost:3001
- **Prometheus**: http://localhost:9090

---

**⚠️ Disclaimer**: This software is for educational purposes only. Use at your own risk. Always test with small amounts first.
