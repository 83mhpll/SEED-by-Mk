#!/bin/bash

# GitHub Setup Script for SUPR Auto Swap Monitor
# This script sets up a new GitHub repository and branch for the auto swap system

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}================================${NC}"
}

# Check if git is installed
check_git() {
    if ! command -v git &> /dev/null; then
        print_error "Git is not installed. Please install git first."
        exit 1
    fi
    print_status "Git is installed"
}

# Check if GitHub CLI is installed
check_gh() {
    if ! command -v gh &> /dev/null; then
        print_warning "GitHub CLI is not installed. You'll need to create the repository manually."
        print_warning "Install GitHub CLI: https://cli.github.com/"
        return 1
    fi
    print_status "GitHub CLI is installed"
    return 0
}

# Initialize git repository
init_git() {
    print_header "Initializing Git Repository"
    
    if [ -d ".git" ]; then
        print_warning "Git repository already exists"
    else
        git init
        print_status "Git repository initialized"
    fi
}

# Create .gitignore file
create_gitignore() {
    print_header "Creating .gitignore"
    
    cat > .gitignore << EOF
# Dependencies
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Environment variables
.env
.env.local
.env.development.local
.env.test.local
.env.production.local
.env_auto_swap
.env_swap_only

# Private keys and sensitive data
privatekey.txt
privatekey_test.txt
*.key
*.pem
*.p12
*.pfx

# Logs
logs/
*.log
npm-debug.log*
yarn-debug.log*
lerna-debug.log*

# Runtime data
pids/
*.pid
*.seed
*.pid.lock

# Coverage directory used by tools like istanbul
coverage/
*.lcov

# nyc test coverage
.nyc_output

# Grunt intermediate storage
.grunt

# Bower dependency directory
bower_components

# node-waf configuration
.lock-wscript

# Compiled binary addons
build/Release

# Dependency directories
node_modules/
jspm_packages/

# TypeScript cache
*.tsbuildinfo

# Optional npm cache directory
.npm

# Optional eslint cache
.eslintcache

# Microbundle cache
.rpt2_cache/
.rts2_cache_cjs/
.rts2_cache_es/
.rts2_cache_umd/

# Optional REPL history
.node_repl_history

# Output of 'npm pack'
*.tgz

# Yarn Integrity file
.yarn-integrity

# dotenv environment variables file
.env
.env.test

# parcel-bundler cache
.cache
.parcel-cache

# Next.js build output
.next

# Nuxt.js build / generate output
.nuxt
dist

# Gatsby files
.cache/
public

# Storybook build outputs
.out
.storybook-out

# Temporary folders
tmp/
temp/

# Editor directories and files
.vscode/
.idea/
*.swp
*.swo
*~

# OS generated files
.DS_Store
.DS_Store?
._*
.Spotlight-V100
.Trashes
ehthumbs.db
Thumbs.db

# Wallet storage
wallet_storage/
*.json

# Proxy files
proxy.txt

# User agents
userAgents.json

# Cookies
cookies/

# Build outputs
build/
dist/
out/

# Test outputs
test-results/
coverage/

# Documentation
docs/
*.md
!README.md

# Configuration files
config.json
settings.json

# Database files
*.db
*.sqlite
*.sqlite3

# Backup files
*.bak
*.backup
*.old

# Archive files
*.zip
*.tar.gz
*.rar

# Executable files
*.exe
*.app
*.dmg
*.pkg
*.deb
*.rpm

# Lock files
package-lock.json
yarn.lock
pnpm-lock.yaml

# IDE files
*.sublime-project
*.sublime-workspace
*.code-workspace

# Local development
.local/
dev/
development/

# Production files
production/
prod/

# Staging files
staging/
stage/

# Deployment files
deploy/
deployment/

# Docker files
Dockerfile
docker-compose.yml
.dockerignore

# Kubernetes files
*.yaml
*.yml
!package.yaml
!package.yml

# Terraform files
*.tf
*.tfstate
*.tfstate.backup

# Ansible files
*.ansible
*.playbook

# CI/CD files
.github/
.gitlab-ci.yml
.travis.yml
.circleci/
azure-pipelines.yml

# Monitoring files
monitoring/
metrics/
logs/

# Security files
*.crt
*.csr
*.key
*.pem
*.p12
*.pfx
*.jks
*.keystore

# Certificate files
certificates/
certs/
ssl/

# SSH files
.ssh/
id_rsa
id_rsa.pub
id_ed25519
id_ed25519.pub

# GPG files
.gpg/
*.gpg
*.asc

# Backup directories
backup/
backups/

# Cache directories
.cache/
cache/

# Temporary directories
tmp/
temp/
temporary/

# Lock directories
.lock/
locks/

# Process files
*.pid
*.sock

# Socket files
*.socket

# Named pipes
*.pipe

# Device files
*.dev

# Character device files
*.char

# Block device files
*.block

# Symbolic links
*.symlink

# Hard links
*.hardlink

# Sparse files
*.sparse

# Compressed files
*.gz
*.bz2
*.xz
*.7z
*.zip
*.tar
*.rar

# Image files
*.img
*.iso
*.dmg
*.vdi
*.vmdk
*.vhd
*.vhdx

# Virtual machine files
*.vmx
*.vbox
*.ovf
*.ova

# Container files
*.container
*.pod

# Kubernetes files
*.k8s
*.kube

# Helm files
*.helm
*.chart

# Terraform files
*.tf
*.tfstate
*.tfplan

# Ansible files
*.ansible
*.playbook

# Puppet files
*.pp
*.puppet

# Chef files
*.rb
*.chef

# Salt files
*.sls
*.salt

# Vagrant files
Vagrantfile
.vagrant/

# Docker files
Dockerfile
docker-compose.yml
.dockerignore

# Kubernetes files
*.yaml
*.yml
!package.yaml
!package.yml

# Helm files
*.helm
*.chart

# Terraform files
*.tf
*.tfstate
*.tfplan

# Ansible files
*.ansible
*.playbook

# Puppet files
*.pp
*.puppet

# Chef files
*.rb
*.chef

# Salt files
*.sls
*.salt

# Vagrant files
Vagrantfile
.vagrant/

# Docker files
Dockerfile
docker-compose.yml
.dockerignore

# Kubernetes files
*.yaml
*.yml
!package.yaml
!package.yml

# Helm files
*.helm
*.chart

# Terraform files
*.tf
*.tfstate
*.tfplan

# Ansible files
*.ansible
*.playbook

# Puppet files
*.pp
*.puppet

# Chef files
*.rb
*.chef

# Salt files
*.sls
*.salt

# Vagrant files
Vagrantfile
.vagrant/
EOF

    print_status ".gitignore file created"
}

# Create README for auto swap system
create_readme() {
    print_header "Creating README for Auto Swap System"
    
    cat > README_AUTO_SWAP.md << EOF
# SUPR Auto Swap Monitor

ระบบตรวจสอบและ swap $SUPR เป็น USDC อัตโนมัติบน Superseed Network

## 🚀 Features

- **Continuous Monitoring**: ตรวจสอบกระเป๋าเงินอย่างต่อเนื่อง
- **Auto Swap**: Swap $SUPR เป็น USDC อัตโนมัติเมื่อตรวจพบ
- **Multiple Notifications**: ส่งแจ้งเตือนผ่าน Discord, Telegram, Webhook
- **Real-time Statistics**: ติดตามสถิติการทำงาน
- **Error Handling**: จัดการข้อผิดพลาดอย่างสมบูรณ์
- **Configurable**: ปรับแต่งได้ตามต้องการ

## 📋 Requirements

- Node.js >= 18.0.0
- Private keys ของกระเป๋าที่ต้องการ monitor
- ETH สำหรับ gas fees
- Internet connection

## 🛠️ Installation

1. **Clone repository**:
\`\`\`bash
git clone https://github.com/yourusername/superseed-auto-swap-monitor.git
cd superseed-auto-swap-monitor
\`\`\`

2. **Install dependencies**:
\`\`\`bash
npm install
\`\`\`

3. **Setup environment**:
\`\`\`bash
cp .env_auto_swap.example .env_auto_swap
\`\`\`

4. **Configure settings**:
Edit \`.env_auto_swap\` file with your settings.

## ⚙️ Configuration

### Environment Variables

\`\`\`env
# Network Settings
SEED_RPC_URL=https://mainnet.superseed.xyz
SEED_CHAIN_ID=5330

# Token Settings
SUPR_ADDRESS=0x6EA1fFcbD7F5D210dB07D9E773862B0512fA219B
USDC_ADDRESS=0xC316C8252B5F2176d0135Ebb0999E99296998F2e
SUPR_PRICE=434.46

# Monitoring Settings
CHECK_INTERVAL=30000          # 30 seconds
MIN_SWAP_AMOUNT=0.1          # Minimum SUPR to trigger swap
MAX_SWAP_AMOUNT=1000000      # Maximum SUPR to swap
AUTO_SWAP_ENABLED=true       # Enable auto swap

# Notification Settings
NOTIFICATION_ENABLED=true
DISCORD_WEBHOOK=https://discord.com/api/webhooks/YOUR_WEBHOOK
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN
TELEGRAM_CHAT_ID=YOUR_CHAT_ID
WEBHOOK_URL=https://your-webhook-url.com

# Wallet Settings
PRIVATE_KEY_FILE=privatekey.txt
\`\`\`

## 🚀 Usage

### Basic Usage

\`\`\`bash
# Start monitoring
npm start

# Or directly
node auto_swap_monitor.js
\`\`\`

### Development Mode

\`\`\`bash
# Start with auto-restart
npm run dev
\`\`\`

### Testing

\`\`\`bash
# Run tests
npm test

# Or directly
node test_auto_swap.js
\`\`\`

## 📊 Monitoring

### Real-time Statistics

The monitor provides real-time statistics:

\`\`\`
📊 Auto Swap Monitor Statistics:
⏱️ Duration: 15 minutes
🔍 Total Checks: 30
🔄 Total Swaps: 5
✅ Successful Swaps: 4
❌ Failed Swaps: 1
💰 Total Swapped: 1250.50 SUPR
👛 Monitored Wallets: 10
📈 Success Rate: 80.00%
\`\`\`

## 🔧 N8N Integration

### N8N Workflow

Import the provided \`n8n_workflow.json\` into your N8N instance:

1. Open N8N interface
2. Go to Workflows
3. Click "Import from File"
4. Select \`n8n_workflow.json\`
5. Configure webhook URLs and API keys
6. Activate the workflow

## 🧪 Testing

### Run All Tests

\`\`\`bash
npm test
\`\`\`

## 🔒 Security

### Best Practices

1. **Private Keys**: Store private keys securely
2. **Environment Variables**: Never commit \`.env\` files
3. **Network Security**: Use secure RPC endpoints
4. **Monitoring**: Monitor for unusual activity
5. **Backup**: Regular backup of configuration

## 🚨 Troubleshooting

### Common Issues

#### 1. "No wallets found"
**Solution**: Check \`privatekey.txt\` file exists and contains valid private keys.

#### 2. "Failed to initialize monitor"
**Solution**: Check network connection and RPC endpoint.

#### 3. "Swap failed: Insufficient balance"
**Solution**: Ensure wallet has enough ETH for gas fees.

#### 4. "Notification failed"
**Solution**: Check webhook URLs and API keys.

## 📚 API Reference

### AutoSwapMonitor Class

\`\`\`javascript
const monitor = new AutoSwapMonitor();

// Initialize
await monitor.initialize();

// Start monitoring
await monitor.start();

// Stop monitoring
monitor.stop();

// Check wallet balance
const balance = await monitor.checkWalletBalance(wallet);

// Perform auto swap
const result = await monitor.performAutoSwap(wallet, amount);

// Send notification
await monitor.sendNotification('success', data);
\`\`\`

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details.

## 🆘 Support

- **GitHub Issues**: [Create an issue](https://github.com/yourusername/superseed-auto-swap-monitor/issues)
- **Discord**: [Join our Discord](https://discord.gg/your-discord)
- **Telegram**: [Join our Telegram](https://t.me/your-telegram)

## 🔗 Links

- **Superseed Network**: https://mainnet.superseed.xyz
- **Documentation**: https://docs.superseed.xyz
- **GitHub Repository**: https://github.com/yourusername/superseed-auto-swap-monitor
- **N8N Workflow**: Import \`n8n_workflow.json\`

---

**⚠️ Disclaimer**: This software is for educational purposes only. Use at your own risk. Always test with small amounts first.
EOF

    print_status "README_AUTO_SWAP.md created"
}

# Create package.json for auto swap system
create_package_json() {
    print_header "Creating package.json for Auto Swap System"
    
    cat > package_auto_swap.json << EOF
{
  "name": "superseed-auto-swap-monitor",
  "version": "1.0.0",
  "description": "Auto swap monitor for SUPR to USDC on Superseed network",
  "main": "auto_swap_monitor.js",
  "scripts": {
    "start": "node auto_swap_monitor.js",
    "dev": "nodemon auto_swap_monitor.js",
    "test": "node test_auto_swap.js",
    "monitor": "node auto_swap_monitor.js",
    "help": "node auto_swap_monitor.js --help",
    "dashboard": "node monitoring_dashboard.js"
  },
  "keywords": [
    "superseed",
    "auto-swap",
    "monitor",
    "supr",
    "usdc",
    "automation",
    "crypto",
    "defi"
  ],
  "author": "Superseed Auto Swap Monitor",
  "license": "MIT",
  "dependencies": {
    "axios": "^1.10.0",
    "chalk": "^4.1.2",
    "dotenv": "^16.6.1",
    "ethers": "^6.15.0",
    "express": "^4.18.2",
    "http-proxy-agent": "^7.0.0",
    "https-proxy-agent": "^7.0.6",
    "node-fetch": "^3.3.2",
    "socks-proxy-agent": "^8.0.5"
  },
  "devDependencies": {
    "nodemon": "^3.1.7"
  },
  "engines": {
    "node": ">=18.0.0"
  },
  "repository": {
    "type": "git",
    "url": "https://github.com/yourusername/superseed-auto-swap-monitor.git"
  },
  "bugs": {
    "url": "https://github.com/yourusername/superseed-auto-swap-monitor/issues"
  },
  "homepage": "https://github.com/yourusername/superseed-auto-swap-monitor#readme"
}
EOF

    print_status "package_auto_swap.json created"
}

# Create GitHub repository
create_github_repo() {
    print_header "Creating GitHub Repository"
    
    if check_gh; then
        # Check if user is authenticated
        if ! gh auth status &> /dev/null; then
            print_warning "Please authenticate with GitHub CLI first:"
            print_warning "Run: gh auth login"
            return 1
        fi
        
        # Create repository
        print_status "Creating GitHub repository..."
        gh repo create superseed-auto-swap-monitor --public --description "Auto swap monitor for SUPR to USDC on Superseed network" --clone=false
        
        # Add remote origin
        git remote add origin https://github.com/$(gh api user --jq .login)/superseed-auto-swap-monitor.git
        
        print_status "GitHub repository created successfully"
        print_status "Repository URL: https://github.com/$(gh api user --jq .login)/superseed-auto-swap-monitor"
    else
        print_warning "GitHub CLI not available. Please create repository manually:"
        print_warning "1. Go to https://github.com/new"
        print_warning "2. Create repository: superseed-auto-swap-monitor"
        print_warning "3. Set as public"
        print_warning "4. Add description: Auto swap monitor for SUPR to USDC on Superseed network"
        print_warning "5. Don't initialize with README, .gitignore, or license"
        print_warning "6. Copy the repository URL and run:"
        print_warning "   git remote add origin <repository-url>"
    fi
}

# Create auto swap branch
create_auto_swap_branch() {
    print_header "Creating Auto Swap Branch"
    
    # Create and switch to auto-swap branch
    git checkout -b auto-swap
    
    # Add auto swap files
    git add auto_swap_monitor.js
    git add .env_auto_swap
    git add test_auto_swap.js
    git add monitoring_dashboard.js
    git add n8n_workflow.json
    git add n8n_setup_guide.md
    git add README_AUTO_SWAP.md
    git add package_auto_swap.json
    
    # Commit changes
    git commit -m "feat: Add auto swap monitoring system

- Add auto swap monitor for SUPR to USDC
- Add monitoring dashboard with web interface
- Add N8N workflow integration
- Add comprehensive testing system
- Add documentation and setup guides
- Add notification system (Discord, Telegram, Webhook)
- Add real-time statistics and monitoring
- Add error handling and recovery
- Add security best practices
- Add performance optimization"

    print_status "Auto swap branch created and committed"
}

# Push to GitHub
push_to_github() {
    print_header "Pushing to GitHub"
    
    # Push auto-swap branch
    git push -u origin auto-swap
    
    # Switch back to main branch
    git checkout main
    
    # Push main branch
    git push -u origin main
    
    print_status "Code pushed to GitHub successfully"
}

# Create deployment script
create_deployment_script() {
    print_header "Creating Deployment Script"
    
    cat > deploy.sh << EOF
#!/bin/bash

# Deployment Script for SUPR Auto Swap Monitor
# This script deploys the auto swap system to production

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "\${GREEN}[INFO]\${NC} \$1"
}

print_warning() {
    echo -e "\${YELLOW}[WARNING]\${NC} \$1"
}

print_error() {
    echo -e "\${RED}[ERROR]\${NC} \$1"
}

print_header() {
    echo -e "\${BLUE}================================\${NC}"
    echo -e "\${BLUE}\$1\${NC}"
    echo -e "\${BLUE}================================\${NC}"
}

# Check if running as root
check_root() {
    if [ "\$EUID" -eq 0 ]; then
        print_warning "Running as root is not recommended"
        print_warning "Please run as a regular user"
        exit 1
    fi
}

# Check system requirements
check_requirements() {
    print_header "Checking System Requirements"
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed"
        print_error "Please install Node.js >= 18.0.0"
        exit 1
    fi
    
    # Check Node.js version
    NODE_VERSION=\$(node --version | cut -d'v' -f2)
    REQUIRED_VERSION="18.0.0"
    
    if [ "\$(printf '%s\n' "\$REQUIRED_VERSION" "\$NODE_VERSION" | sort -V | head -n1)" != "\$REQUIRED_VERSION" ]; then
        print_error "Node.js version \$NODE_VERSION is not supported"
        print_error "Please install Node.js >= \$REQUIRED_VERSION"
        exit 1
    fi
    
    print_status "Node.js version \$NODE_VERSION is supported"
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        print_error "npm is not installed"
        print_error "Please install npm"
        exit 1
    fi
    
    print_status "npm is installed"
}

# Install dependencies
install_dependencies() {
    print_header "Installing Dependencies"
    
    # Install Node.js dependencies
    npm install
    
    print_status "Dependencies installed successfully"
}

# Setup environment
setup_environment() {
    print_header "Setting up Environment"
    
    # Create environment file if it doesn't exist
    if [ ! -f ".env_auto_swap" ]; then
        print_warning "Environment file not found"
        print_warning "Please create .env_auto_swap file with your configuration"
        print_warning "You can copy from .env_auto_swap.example"
        exit 1
    fi
    
    # Create private key file if it doesn't exist
    if [ ! -f "privatekey.txt" ]; then
        print_warning "Private key file not found"
        print_warning "Please create privatekey.txt file with your private keys"
        exit 1
    fi
    
    print_status "Environment setup completed"
}

# Run tests
run_tests() {
    print_header "Running Tests"
    
    # Run auto swap tests
    if [ -f "test_auto_swap.js" ]; then
        print_status "Running auto swap tests..."
        node test_auto_swap.js
    else
        print_warning "Auto swap tests not found"
    fi
    
    print_status "Tests completed"
}

# Start services
start_services() {
    print_header "Starting Services"
    
    # Start auto swap monitor
    print_status "Starting auto swap monitor..."
    nohup node auto_swap_monitor.js > auto_swap_monitor.log 2>&1 &
    echo \$! > auto_swap_monitor.pid
    
    # Start monitoring dashboard
    print_status "Starting monitoring dashboard..."
    nohup node monitoring_dashboard.js > monitoring_dashboard.log 2>&1 &
    echo \$! > monitoring_dashboard.pid
    
    print_status "Services started successfully"
    print_status "Auto swap monitor PID: \$(cat auto_swap_monitor.pid)"
    print_status "Monitoring dashboard PID: \$(cat monitoring_dashboard.pid)"
    print_status "Dashboard URL: http://localhost:3000"
}

# Check service status
check_status() {
    print_header "Checking Service Status"
    
    # Check auto swap monitor
    if [ -f "auto_swap_monitor.pid" ]; then
        PID=\$(cat auto_swap_monitor.pid)
        if ps -p \$PID > /dev/null; then
            print_status "Auto swap monitor is running (PID: \$PID)"
        else
            print_warning "Auto swap monitor is not running"
        fi
    else
        print_warning "Auto swap monitor PID file not found"
    fi
    
    # Check monitoring dashboard
    if [ -f "monitoring_dashboard.pid" ]; then
        PID=\$(cat monitoring_dashboard.pid)
        if ps -p \$PID > /dev/null; then
            print_status "Monitoring dashboard is running (PID: \$PID)"
        else
            print_warning "Monitoring dashboard is not running"
        fi
    else
        print_warning "Monitoring dashboard PID file not found"
    fi
}

# Stop services
stop_services() {
    print_header "Stopping Services"
    
    # Stop auto swap monitor
    if [ -f "auto_swap_monitor.pid" ]; then
        PID=\$(cat auto_swap_monitor.pid)
        if ps -p \$PID > /dev/null; then
            kill \$PID
            print_status "Auto swap monitor stopped"
        else
            print_warning "Auto swap monitor was not running"
        fi
        rm -f auto_swap_monitor.pid
    fi
    
    # Stop monitoring dashboard
    if [ -f "monitoring_dashboard.pid" ]; then
        PID=\$(cat monitoring_dashboard.pid)
        if ps -p \$PID > /dev/null; then
            kill \$PID
            print_status "Monitoring dashboard stopped"
        else
            print_warning "Monitoring dashboard was not running"
        fi
        rm -f monitoring_dashboard.pid
    fi
}

# Show logs
show_logs() {
    print_header "Showing Logs"
    
    # Show auto swap monitor logs
    if [ -f "auto_swap_monitor.log" ]; then
        print_status "Auto swap monitor logs:"
        tail -n 20 auto_swap_monitor.log
    fi
    
    # Show monitoring dashboard logs
    if [ -f "monitoring_dashboard.log" ]; then
        print_status "Monitoring dashboard logs:"
        tail -n 20 monitoring_dashboard.log
    fi
}

# Main function
main() {
    case "\$1" in
        "install")
            check_root
            check_requirements
            install_dependencies
            setup_environment
            ;;
        "start")
            start_services
            ;;
        "stop")
            stop_services
            ;;
        "restart")
            stop_services
            sleep 2
            start_services
            ;;
        "status")
            check_status
            ;;
        "test")
            run_tests
            ;;
        "logs")
            show_logs
            ;;
        *)
            echo "Usage: \$0 {install|start|stop|restart|status|test|logs}"
            echo ""
            echo "Commands:"
            echo "  install  - Install dependencies and setup environment"
            echo "  start    - Start all services"
            echo "  stop     - Stop all services"
            echo "  restart  - Restart all services"
            echo "  status   - Check service status"
            echo "  test     - Run tests"
            echo "  logs     - Show service logs"
            exit 1
            ;;
    esac
}

# Run main function
main "\$@"
EOF

    chmod +x deploy.sh
    print_status "Deployment script created"
}

# Main function
main() {
    print_header "GitHub Setup for SUPR Auto Swap Monitor"
    
    # Check requirements
    check_git
    
    # Initialize git
    init_git
    
    # Create files
    create_gitignore
    create_readme
    create_package_json
    create_deployment_script
    
    # Create GitHub repository
    create_github_repo
    
    # Create auto swap branch
    create_auto_swap_branch
    
    # Push to GitHub
    push_to_github
    
    print_header "Setup Complete!"
    print_status "GitHub repository created successfully"
    print_status "Auto swap branch created and pushed"
    print_status "Deployment script created"
    print_status ""
    print_status "Next steps:"
    print_status "1. Configure your environment variables in .env_auto_swap"
    print_status "2. Add your private keys to privatekey.txt"
    print_status "3. Run: ./deploy.sh install"
    print_status "4. Run: ./deploy.sh start"
    print_status "5. Access dashboard at http://localhost:3000"
    print_status ""
    print_status "Repository URL: https://github.com/yourusername/superseed-auto-swap-monitor"
    print_status "Auto swap branch: https://github.com/yourusername/superseed-auto-swap-monitor/tree/auto-swap"
}

# Run main function
main "$@"
