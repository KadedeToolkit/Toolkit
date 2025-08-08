#!/usr/bin/env node

/**
 * Script untuk build dan publish release KaDeDe Toolkit
 * Automates the complete release process from build to GitHub publication
 */

const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');
const readline = require('readline');

class ReleaseBuilder {
    constructor() {
        this.packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
        this.currentVersion = this.packageJson.version;
        this.projectRoot = path.join(__dirname, '..');
        this.distDir = path.join(this.projectRoot, 'dist');
        
        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
    }

    log(message, type = 'info') {
        const timestamp = new Date().toISOString();
        const prefix = {
            info: '📋',
            success: '✅',
            error: '❌',
            warning: '⚠️',
            build: '🔨',
            publish: '🚀',
            question: '❓'
        }[type] || '📋';
        
        console.log(`${prefix} [${timestamp}] ${message}`);
    }

    async askQuestion(question) {
        return new Promise((resolve) => {
            this.rl.question(`❓ ${question} `, resolve);
        });
    }

    async checkPrerequisites() {
        this.log('Checking prerequisites...', 'info');
        
        // Check if GH_TOKEN is set
        if (!process.env.GH_TOKEN) {
            this.log('⚠️ GH_TOKEN environment variable not set', 'warning');
            this.log('This is required for automatic GitHub publishing', 'warning');
            
            const continueWithoutToken = await this.askQuestion('Continue without GH_TOKEN? (y/N):');
            if (continueWithoutToken.toLowerCase() !== 'y') {
                this.log('Please set GH_TOKEN and try again', 'error');
                process.exit(1);
            }
        } else {
            this.log('✅ GH_TOKEN is set', 'success');
        }
        
        // Check if git is clean
        try {
            const gitStatus = execSync('git status --porcelain', { cwd: this.projectRoot, encoding: 'utf8' });
            if (gitStatus.trim()) {
                this.log('⚠️ Git working directory is not clean', 'warning');
                this.log('Uncommitted changes detected:', 'warning');
                console.log(gitStatus);
                
                const continueWithChanges = await this.askQuestion('Continue anyway? (y/N):');
                if (continueWithChanges.toLowerCase() !== 'y') {
                    this.log('Please commit or stash changes and try again', 'error');
                    process.exit(1);
                }
            } else {
                this.log('✅ Git working directory is clean', 'success');
            }
        } catch (error) {
            this.log('⚠️ Could not check git status', 'warning');
        }
    }

    async promptVersionUpdate() {
        this.log(`Current version: ${this.currentVersion}`, 'info');
        
        const updateVersion = await this.askQuestion('Update version before build? (y/N):');
        if (updateVersion.toLowerCase() === 'y') {
            const versionType = await this.askQuestion('Version type (patch/minor/major) or specific version:');
            
            try {
                if (['patch', 'minor', 'major'].includes(versionType)) {
                    execSync(`npm version ${versionType} --no-git-tag-version`, { cwd: this.projectRoot, stdio: 'inherit' });
                } else if (versionType.match(/^\d+\.\d+\.\d+$/)) {
                    // Update package.json manually for specific version
                    this.packageJson.version = versionType;
                    fs.writeFileSync(
                        path.join(this.projectRoot, 'package.json'),
                        JSON.stringify(this.packageJson, null, 2) + '\n'
                    );
                } else {
                    this.log('Invalid version format', 'error');
                    process.exit(1);
                }
                
                // Reload package.json
                this.packageJson = JSON.parse(fs.readFileSync(path.join(this.projectRoot, 'package.json'), 'utf8'));
                this.currentVersion = this.packageJson.version;
                
                this.log(`Version updated to: ${this.currentVersion}`, 'success');
            } catch (error) {
                this.log(`Failed to update version: ${error.message}`, 'error');
                process.exit(1);
            }
        }
    }

    async cleanDistDirectory() {
        this.log('Cleaning dist directory...', 'build');
        
        if (fs.existsSync(this.distDir)) {
            try {
                execSync(`rmdir /s /q "${this.distDir}"`, { cwd: this.projectRoot });
                this.log('✅ Dist directory cleaned', 'success');
            } catch (error) {
                this.log('⚠️ Could not clean dist directory', 'warning');
            }
        }
    }

    async buildApplication() {
        this.log('Building application...', 'build');
        
        try {
            // Install dependencies first
            this.log('Installing dependencies...', 'build');
            execSync('npm install', { cwd: this.projectRoot, stdio: 'inherit' });
            
            // Build the application
            this.log('Building Electron application...', 'build');
            execSync('npm run build', { cwd: this.projectRoot, stdio: 'inherit' });
            
            this.log('✅ Application built successfully', 'success');
            
            // Verify installer exists
            const installerPattern = new RegExp(`KaDeDe Toolkit Launcher Setup ${this.currentVersion}\.exe$`);
            const files = fs.readdirSync(this.distDir);
            const installerFile = files.find(file => installerPattern.test(file));
            
            if (installerFile) {
                const installerPath = path.join(this.distDir, installerFile);
                const stats = fs.statSync(installerPath);
                const sizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
                
                this.log(`✅ Installer created: ${installerFile} (${sizeInMB} MB)`, 'success');
                return installerPath;
            } else {
                throw new Error('Installer file not found after build');
            }
            
        } catch (error) {
            this.log(`Build failed: ${error.message}`, 'error');
            throw error;
        }
    }

    async createGitTag() {
        const tagName = `v${this.currentVersion}`;
        
        try {
            // Check if tag already exists
            try {
                execSync(`git rev-parse ${tagName}`, { cwd: this.projectRoot, stdio: 'ignore' });
                this.log(`⚠️ Tag ${tagName} already exists`, 'warning');
                
                const overwriteTag = await this.askQuestion('Overwrite existing tag? (y/N):');
                if (overwriteTag.toLowerCase() === 'y') {
                    execSync(`git tag -d ${tagName}`, { cwd: this.projectRoot });
                    execSync(`git push origin :refs/tags/${tagName}`, { cwd: this.projectRoot });
                } else {
                    return false;
                }
            } catch {
                // Tag doesn't exist, which is good
            }
            
            // Create new tag
            execSync(`git add .`, { cwd: this.projectRoot });
            execSync(`git commit -m "Release v${this.currentVersion}" || echo "No changes to commit"`, { cwd: this.projectRoot });
            execSync(`git tag -a ${tagName} -m "Release v${this.currentVersion}"`, { cwd: this.projectRoot });
            execSync(`git push origin main`, { cwd: this.projectRoot });
            execSync(`git push origin ${tagName}`, { cwd: this.projectRoot });
            
            this.log(`✅ Git tag ${tagName} created and pushed`, 'success');
            return true;
            
        } catch (error) {
            this.log(`Failed to create git tag: ${error.message}`, 'error');
            return false;
        }
    }

    async publishToGitHub() {
        this.log('Publishing to GitHub...', 'publish');
        
        try {
            // Try automatic publish with electron-builder
            this.log('Attempting automatic publish...', 'publish');
            execSync('npm run publish', { cwd: this.projectRoot, stdio: 'inherit' });
            
            this.log('✅ Successfully published to GitHub', 'success');
            return true;
            
        } catch (error) {
            this.log('⚠️ Automatic publish failed, trying manual approach...', 'warning');
            
            try {
                // Manual publish using our script
                execSync('node scripts/publish-release.js', { cwd: this.projectRoot, stdio: 'inherit' });
                
                this.log('✅ Successfully published to GitHub (manual)', 'success');
                return true;
                
            } catch (manualError) {
                this.log(`Manual publish also failed: ${manualError.message}`, 'error');
                
                // Provide manual instructions
                this.log('\n📋 MANUAL PUBLISH INSTRUCTIONS:', 'info');
                this.log('1. Go to: https://github.com/KadedeToolkit/Toolkit/releases/new');
                this.log(`2. Tag version: v${this.currentVersion}`);
                this.log(`3. Release title: KaDeDe Toolkit v${this.currentVersion}`);
                this.log('4. Upload installer from dist/ directory');
                this.log('5. Upload latest.yml from dist/ directory');
                this.log('6. Publish release');
                
                return false;
            }
        }
    }

    async runTests() {
        this.log('Running update system tests...', 'build');
        
        try {
            execSync('node scripts/test-update-system.js', { cwd: this.projectRoot, stdio: 'inherit' });
            this.log('✅ All tests passed', 'success');
            return true;
        } catch (error) {
            this.log('⚠️ Some tests failed', 'warning');
            
            const continueAnyway = await this.askQuestion('Continue with publish anyway? (y/N):');
            return continueAnyway.toLowerCase() === 'y';
        }
    }

    async showSummary(success) {
        this.log('\n📊 RELEASE SUMMARY:', 'info');
        this.log(`Version: ${this.currentVersion}`);
        this.log(`Status: ${success ? '✅ SUCCESS' : '❌ FAILED'}`);
        
        if (success) {
            this.log('\n🎉 Release completed successfully!', 'success');
            this.log('\n📋 NEXT STEPS:', 'info');
            this.log('1. ✅ Check GitHub release: https://github.com/KadedeToolkit/Toolkit/releases');
            this.log('2. ✅ Test auto-update functionality');
            this.log('3. ✅ Monitor user adoption');
            this.log('4. ✅ Update documentation if needed');
        } else {
            this.log('\n❌ Release failed. Please check errors above.', 'error');
        }
    }

    async run() {
        try {
            this.log(`Starting release process for KaDeDe Toolkit v${this.currentVersion}`);
            
            // Step 1: Check prerequisites
            await this.checkPrerequisites();
            
            // Step 2: Prompt for version update
            await this.promptVersionUpdate();
            
            // Step 3: Clean dist directory
            await this.cleanDistDirectory();
            
            // Step 4: Build application
            const installerPath = await this.buildApplication();
            
            // Step 5: Run tests
            const testsPass = await this.runTests();
            if (!testsPass) {
                this.log('Aborting release due to test failures', 'error');
                process.exit(1);
            }
            
            // Step 6: Create git tag
            const tagCreated = await this.createGitTag();
            if (!tagCreated) {
                this.log('Aborting release due to git tag issues', 'error');
                process.exit(1);
            }
            
            // Step 7: Publish to GitHub
            const publishSuccess = await this.publishToGitHub();
            
            // Step 8: Show summary
            await this.showSummary(publishSuccess);
            
            this.rl.close();
            
            if (!publishSuccess) {
                process.exit(1);
            }
            
        } catch (error) {
            this.log(`Release process failed: ${error.message}`, 'error');
            this.rl.close();
            process.exit(1);
        }
    }
}

// Run if called directly
if (require.main === module) {
    const builder = new ReleaseBuilder();
    builder.run();
}

module.exports = ReleaseBuilder;