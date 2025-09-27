# N8N Setup Guide for SUPR Auto Swap Monitor

คู่มือการตั้งค่า N8N workflow สำหรับระบบ auto swap $SUPR เป็น USDC

## 🚀 Prerequisites

- N8N instance (self-hosted or cloud)
- Node.js >= 18.0.0
- Internet connection
- RPC access to Superseed network

## 📋 Installation

### 1. Install N8N

```bash
# Install N8N globally
npm install -g n8n

# Or using yarn
yarn global add n8n
```

### 2. Start N8N

```bash
# Start N8N
n8n start

# Or with custom port
n8n start --port 5678
```

### 3. Access N8N Interface

Open your browser and go to:
- **Local**: http://localhost:5678
- **Custom Port**: http://localhost:YOUR_PORT

## 🔧 Configuration

### 1. Import Workflow

1. Open N8N interface
2. Go to **Workflows**
3. Click **Import from File**
4. Select `n8n_workflow.json`
5. Click **Import**

### 2. Configure Environment Variables

Create `.env` file in your N8N directory:

```env
# Superseed Network
SEED_RPC_URL=https://mainnet.superseed.xyz
SEED_CHAIN_ID=5330

# Token Addresses
SUPR_ADDRESS=0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B
USDC_ADDRESS=0xC316C8252B5F2176d0135Ebb0999E99296998F2e

# Wallet Configuration
WALLET_ADDRESSES=0x1234567890123456789012345678901234567890,0xabcdefabcdefabcdefabcdefabcdefabcdefabcd

# Notification Settings
DISCORD_WEBHOOK=https://discord.com/api/webhooks/YOUR_WEBHOOK
TELEGRAM_BOT_TOKEN=1234567890:ABCDEFGHIJKLMNOPQRSTUVWXYZ
TELEGRAM_CHAT_ID=123456789

# API Keys
ETHERSCAN_API_KEY=YOUR_ETHERSCAN_API_KEY
COINGECKO_API_KEY=YOUR_COINGECKO_API_KEY

# Monitoring Settings
CHECK_INTERVAL=30000
MIN_SWAP_AMOUNT=0.1
MAX_SWAP_AMOUNT=1000000
```

### 3. Configure Nodes

#### Cron Trigger Node
- **Interval**: 30 seconds
- **Timezone**: Your timezone

#### HTTP Request Nodes
- **RPC URL**: `https://mainnet.superseed.xyz`
- **Method**: POST
- **Headers**: `Content-Type: application/json`

#### Discord Webhook
- **Webhook URL**: Your Discord webhook URL
- **Content**: Custom message template

#### Telegram Bot
- **Bot Token**: Your Telegram bot token
- **Chat ID**: Your Telegram chat ID

## 🔄 Workflow Overview

### 1. Trigger (Cron)
- Runs every 30 seconds
- Triggers the monitoring cycle

### 2. Balance Check
- Checks SUPR balance for each wallet
- Uses RPC call to get balance

### 3. Condition Check
- If balance > 0, proceed to swap
- If balance = 0, skip to next wallet

### 4. Gas Check
- Checks ETH balance for gas fees
- Ensures sufficient gas for transaction

### 5. Swap Execution
- Executes SUPR to USDC swap
- Uses UniversalRouter contract

### 6. Transaction Monitoring
- Monitors transaction status
- Checks for success/failure

### 7. Notifications
- Sends success notification
- Sends error notification if failed

## 📊 Node Configuration

### Cron Trigger
```json
{
  "rule": {
    "interval": [
      {
        "field": "seconds",
        "secondsInterval": 30
      }
    ]
  }
}
```

### HTTP Request (Balance Check)
```json
{
  "url": "https://mainnet.superseed.xyz",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "jsonrpc": "2.0",
      "method": "eth_call",
      "params": [
        {
          "to": "0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B",
          "data": "0x70a08231000000000000000000000000{{$json.wallet_address}}"
        },
        "latest"
      ],
      "id": 1
    }
  }
}
```

### If Condition (Balance Check)
```json
{
  "conditions": {
    "options": {
      "caseSensitive": true,
      "leftValue": "",
      "typeValidation": "strict"
    },
    "conditions": [
      {
        "id": "balance-check",
        "leftValue": "={{$json.result}}",
        "rightValue": "0x0",
        "operator": {
          "type": "string",
          "operation": "notEqual"
        }
      }
    ],
    "combinator": "and"
  }
}
```

### Discord Webhook
```json
{
  "url": "https://discord.com/api/webhooks/YOUR_WEBHOOK",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "content": "🎉 SUPR Auto Swap Executed!\nWallet: {{$json.wallet_address}}\nAmount: {{$json.amount}} SUPR\nTX Hash: {{$json.txHash}}"
    }
  }
}
```

### Telegram Bot
```json
{
  "url": "https://api.telegram.org/bot{{$json.bot_token}}/sendMessage",
  "method": "POST",
  "headers": {
    "Content-Type": "application/json"
  },
  "body": {
    "json": {
      "chat_id": "{{$json.chat_id}}",
      "text": "🎉 SUPR Auto Swap Executed!\nWallet: {{$json.wallet_address}}\nAmount: {{$json.amount}} SUPR\nTX Hash: {{$json.txHash}}",
      "parse_mode": "HTML"
    }
  }
}
```

## 🔧 Advanced Configuration

### 1. Custom Check Interval

```json
{
  "rule": {
    "interval": [
      {
        "field": "seconds",
        "secondsInterval": 15
      }
    ]
  }
}
```

### 2. Multiple Wallets

```json
{
  "wallets": [
    "0x1234567890123456789012345678901234567890",
    "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
    "0x9876543210987654321098765432109876543210"
  ]
}
```

### 3. Custom Notifications

```json
{
  "discord": {
    "webhook": "https://discord.com/api/webhooks/YOUR_WEBHOOK",
    "message": "🚀 SUPR Detected!\nWallet: {{$json.wallet}}\nBalance: {{$json.balance}} SUPR\nTime: {{$json.timestamp}}"
  },
  "telegram": {
    "bot_token": "YOUR_BOT_TOKEN",
    "chat_id": "YOUR_CHAT_ID",
    "message": "🚀 SUPR Detected!\nWallet: {{$json.wallet}}\nBalance: {{$json.balance}} SUPR\nTime: {{$json.timestamp}}"
  }
}
```

## 🧪 Testing

### 1. Test Workflow

1. Open workflow in N8N
2. Click **Execute Workflow**
3. Check execution log
4. Verify notifications

### 2. Test Individual Nodes

1. Select a node
2. Click **Execute Node**
3. Check output
4. Debug if needed

### 3. Test Notifications

```bash
# Test Discord webhook
curl -X POST "https://discord.com/api/webhooks/YOUR_WEBHOOK" \
  -H "Content-Type: application/json" \
  -d '{"content": "Test message"}'

# Test Telegram bot
curl -X POST "https://api.telegram.org/botYOUR_BOT_TOKEN/sendMessage" \
  -H "Content-Type: application/json" \
  -d '{"chat_id": "YOUR_CHAT_ID", "text": "Test message"}'
```

## 🚨 Troubleshooting

### Common Issues

#### 1. "Workflow not executing"
**Solution**: Check cron trigger configuration and timezone.

#### 2. "RPC calls failing"
**Solution**: Verify RPC URL and network connectivity.

#### 3. "Notifications not sending"
**Solution**: Check webhook URLs and API keys.

#### 4. "Balance check failing"
**Solution**: Verify wallet addresses and token contract.

### Debug Mode

1. Enable debug logging in N8N
2. Check execution logs
3. Verify node outputs
4. Test individual nodes

### Log Files

```bash
# N8N logs
tail -f ~/.n8n/logs/n8n.log

# Custom logs
tail -f /path/to/your/logs/n8n.log
```

## 📈 Performance Optimization

### 1. Reduce Check Interval

```json
{
  "rule": {
    "interval": [
      {
        "field": "seconds",
        "secondsInterval": 10
      }
    ]
  }
}
```

### 2. Parallel Processing

```json
{
  "parallel": true,
  "maxConcurrency": 5
}
```

### 3. Error Handling

```json
{
  "errorHandling": {
    "continueOnError": true,
    "retryOnError": true,
    "maxRetries": 3
  }
}
```

## 🔒 Security

### 1. Environment Variables

```env
# Never commit these to version control
DISCORD_WEBHOOK=your_webhook_url
TELEGRAM_BOT_TOKEN=your_bot_token
ETHERSCAN_API_KEY=your_api_key
```

### 2. Access Control

```json
{
  "security": {
    "authentication": true,
    "authorization": true,
    "rateLimiting": true
  }
}
```

### 3. Data Protection

```json
{
  "dataProtection": {
    "encryption": true,
    "backup": true,
    "retention": "30d"
  }
}
```

## 📚 API Reference

### N8N Nodes Used

- **Cron Trigger**: Scheduled execution
- **HTTP Request**: RPC calls and notifications
- **If Condition**: Logic branching
- **Set**: Data manipulation
- **Function**: Custom logic
- **Webhook**: External triggers

### Custom Functions

```javascript
// Balance conversion
function convertBalance(hexBalance) {
  return parseInt(hexBalance, 16) / Math.pow(10, 18);
}

// Gas estimation
function estimateGas(transaction) {
  return transaction.gasLimit * 1.1;
}

// Price calculation
function calculatePrice(amount, rate) {
  return amount * rate;
}
```

## 🔗 Integration

### 1. External APIs

- **Etherscan**: Transaction monitoring
- **CoinGecko**: Price data
- **Discord**: Notifications
- **Telegram**: Notifications

### 2. Database Integration

```json
{
  "database": {
    "type": "postgresql",
    "host": "localhost",
    "port": 5432,
    "database": "n8n",
    "username": "n8n",
    "password": "password"
  }
}
```

### 3. Monitoring

```json
{
  "monitoring": {
    "healthCheck": true,
    "metrics": true,
    "alerts": true
  }
}
```

## 📄 Documentation

### 1. Workflow Documentation

```markdown
# SUPR Auto Swap Monitor Workflow

## Overview
This workflow monitors SUPR balances and automatically swaps to USDC.

## Nodes
- Cron Trigger: Runs every 30 seconds
- HTTP Request: Checks balances and executes swaps
- If Condition: Logic branching
- Webhook: Sends notifications

## Configuration
- Check interval: 30 seconds
- Min swap amount: 0.1 SUPR
- Max swap amount: 1000000 SUPR
```

### 2. API Documentation

```yaml
openapi: 3.0.0
info:
  title: SUPR Auto Swap Monitor API
  version: 1.0.0
paths:
  /api/balance:
    get:
      summary: Get wallet balance
      parameters:
        - name: address
          in: query
          required: true
          schema:
            type: string
      responses:
        200:
          description: Balance retrieved
          content:
            application/json:
              schema:
                type: object
                properties:
                  balance:
                    type: string
                  address:
                    type: string
```

## 🆘 Support

### 1. N8N Documentation

- **Official Docs**: https://docs.n8n.io
- **Community**: https://community.n8n.io
- **GitHub**: https://github.com/n8n-io/n8n

### 2. Superseed Network

- **Documentation**: https://docs.superseed.xyz
- **Discord**: https://discord.gg/superseed
- **Telegram**: https://t.me/superseed

### 3. Troubleshooting

```bash
# Check N8N status
n8n status

# Restart N8N
n8n restart

# Check logs
n8n logs

# Update N8N
npm update -g n8n
```

---

**⚠️ Disclaimer**: This setup guide is for educational purposes only. Always test with small amounts first and use at your own risk.
