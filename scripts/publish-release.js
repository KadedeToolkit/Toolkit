#!/usr/bin/env node

/**
 * Script untuk publikasi release KaDeDe Toolkit
 * Handles GitHub release creation dengan installer upload
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Configuration
const CONFIG = {
    repoOwner: 'KadedeToolkit',
    repoName: 'Toolkit',
    distDir: path.join(__dirname, '..', 'dist'),
    packageJsonPath: path.join(__dirname, '..', 'package.json')
};

class ReleasePublisher {
    constructor() {
        this.packageJson = JSON.parse(fs.readFileSync(CONFIG.packageJsonPath, 'utf8'));
        this.version = this.packageJson.version;
        this.tagName = `v${this.version}`;
    }

    log(message, type = 'info') {
        const timestamp = new Date().toISOString();
        const prefix = {
            info: '📋',
            success: '✅',
            error: '❌',
            warning: '⚠️'
        }[type] || '📋';
        
        console.log(`${prefix} [${timestamp}] ${message}`);
    }

    checkPrerequisites() {
        this.log('Checking prerequisites...');
        
        // Check if GH_TOKEN is set
        if (!process.env.GH_TOKEN) {
            throw new Error('GH_TOKEN environment variable is not set. Please set your GitHub Personal Access Token.');
        }
        
        // Check if dist directory exists
        if (!fs.existsSync(CONFIG.distDir)) {
            throw new Error(`Distribution directory not found: ${CONFIG.distDir}`);
        }
        
        // Find installer file
        const installerPattern = new RegExp(`KaDeDe Toolkit Launcher Setup ${this.version}\.exe$`);
        const distFiles = fs.readdirSync(CONFIG.distDir);
        const installerFile = distFiles.find(file => installerPattern.test(file));
        
        if (!installerFile) {
            throw new Error(`Installer file not found for version ${this.version}`);
        }
        
        this.installerPath = path.join(CONFIG.distDir, installerFile);
        this.installerSize = fs.statSync(this.installerPath).size;
        
        this.log(`Found installer: ${installerFile} (${this.formatBytes(this.installerSize)})`, 'success');
    }

    formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    generateReleaseNotes() {
        return `## 🚀 KaDeDe Toolkit ${this.version}

### ✨ New Features
- ✅ SQLite3 database integration untuk history dan cache
- ✅ Pinterest downloader dengan fitur history
- ✅ Facebook downloader dengan Puppeteer fallback
- ✅ Auto-update system terintegrasi
- ✅ Firebase user management dan analytics

### 🔧 Technical Improvements
- Fixed SQLite3 build dan dependency issues
- Optimized installer size dan performance
- Enhanced error handling dan logging
- Improved UI/UX untuk semua modules

### 📦 Installation
1. Download installer di bawah ini
2. Run sebagai Administrator (jika diperlukan)
3. Follow installation wizard
4. Launch aplikasi dan login

### 🔄 Auto-Update
Aplikasi akan otomatis check untuk update baru. User dapat:
- Manual check via Settings > App Updates
- Download dan install update dengan satu klik
- Progress tracking untuk download

---
**File Size**: ~${this.formatBytes(this.installerSize)}  
**Platform**: Windows x64  
**Requirements**: Windows 10/11

### 🔗 Links
- **Repository**: https://github.com/${CONFIG.repoOwner}/${CONFIG.repoName}
- **Issues**: https://github.com/${CONFIG.repoOwner}/${CONFIG.repoName}/issues
- **Documentation**: https://github.com/${CONFIG.repoOwner}/${CONFIG.repoName}#readme`;
    }

    async publishWithElectronBuilder() {
        this.log('Publishing release using electron-builder...');
        
        try {
            // Use electron-builder publish
            execSync('npm run publish', { 
                stdio: 'inherit',
                env: { ...process.env, GH_TOKEN: process.env.GH_TOKEN }
            });
            
            this.log('Release published successfully with electron-builder!', 'success');
            return true;
        } catch (error) {
            this.log(`electron-builder publish failed: ${error.message}`, 'error');
            return false;
        }
    }

    async publishManually() {
        this.log('Creating manual release instructions...');
        
        const releaseNotes = this.generateReleaseNotes();
        const instructionsFile = path.join(__dirname, '..', 'MANUAL_RELEASE_INSTRUCTIONS.md');
        
        const instructions = `# Manual Release Instructions for ${this.tagName}

## GitHub Release Creation

1. **Go to GitHub Releases**: https://github.com/${CONFIG.repoOwner}/${CONFIG.repoName}/releases

2. **Click "Create a new release"**

3. **Fill in the details**:
   - **Tag**: \`${this.tagName}\` (should be available)
   - **Title**: \`KaDeDe Toolkit ${this.version}\`
   - **Description**: Copy the release notes below

4. **Upload installer**:
   - File: \`${path.basename(this.installerPath)}\`
   - Location: \`${this.installerPath}\`
   - Size: ${this.formatBytes(this.installerSize)}

5. **Publish**:
   - ✅ Check "Set as the latest release"
   - Click "Publish release"

## Release Notes

\`\`\`markdown
${releaseNotes}
\`\`\`

## Verification

After publishing, verify:
- [ ] Release is marked as "Latest"
- [ ] Installer file is downloadable
- [ ] \`latest.yml\` is generated
- [ ] Auto-update detection works

---
**Generated**: ${new Date().toISOString()}  
**Version**: ${this.version}  
**Tag**: ${this.tagName}
`;
        
        fs.writeFileSync(instructionsFile, instructions);
        this.log(`Manual release instructions created: ${instructionsFile}`, 'success');
        
        // Also create a simple release notes file
        const releaseNotesFile = path.join(__dirname, '..', `RELEASE_NOTES_${this.version}.md`);
        fs.writeFileSync(releaseNotesFile, releaseNotes);
        this.log(`Release notes created: ${releaseNotesFile}`, 'success');
    }

    async run() {
        try {
            this.log(`Starting release publication for version ${this.version}`);
            
            // Check prerequisites
            this.checkPrerequisites();
            
            // Try automatic publish first
            const automaticSuccess = await this.publishWithElectronBuilder();
            
            if (!automaticSuccess) {
                this.log('Automatic publish failed, creating manual instructions...', 'warning');
                await this.publishManually();
                
                this.log('\n📋 NEXT STEPS:', 'info');
                this.log('1. Check MANUAL_RELEASE_INSTRUCTIONS.md for detailed steps');
                this.log('2. Go to GitHub and create the release manually');
                this.log('3. Upload the installer file');
                this.log('4. Test auto-update functionality');
            } else {
                this.log('\n🎉 RELEASE PUBLISHED SUCCESSFULLY!', 'success');
                this.log('1. Check GitHub releases page');
                this.log('2. Test auto-update functionality');
                this.log('3. Monitor download metrics');
            }
            
            this.log(`\n🔗 GitHub Releases: https://github.com/${CONFIG.repoOwner}/${CONFIG.repoName}/releases`);
            
        } catch (error) {
            this.log(`Release publication failed: ${error.message}`, 'error');
            process.exit(1);
        }
    }
}

// Run if called directly
if (require.main === module) {
    const publisher = new ReleasePublisher();
    publisher.run();
}

module.exports = ReleasePublisher;