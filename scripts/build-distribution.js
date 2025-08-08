const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Script untuk build dan distribusi KaDeDe Toolkit
 * Menjalankan proses build yang aman dengan verifikasi
 */

class DistributionBuilder {
    constructor() {
        this.projectRoot = path.join(__dirname, '..');
        this.distPath = path.join(this.projectRoot, 'dist');
        this.packageJson = require(path.join(this.projectRoot, 'package.json'));
        this.buildLog = [];
    }

    log(message, type = 'INFO') {
        const timestamp = new Date().toISOString();
        const logMessage = `[${timestamp}] [${type}] ${message}`;
        console.log(logMessage);
        this.buildLog.push(logMessage);
    }

    async runCommand(command, description) {
        this.log(`Starting: ${description}`);
        try {
            const output = execSync(command, { 
                cwd: this.projectRoot, 
                encoding: 'utf8',
                stdio: 'pipe'
            });
            this.log(`Completed: ${description}`);
            return output;
        } catch (error) {
            this.log(`Failed: ${description} - ${error.message}`, 'ERROR');
            throw error;
        }
    }

    async verifyEnvironment() {
        this.log('Verifying build environment...');
        
        // Check Node.js version
        const nodeVersion = process.version;
        this.log(`Node.js version: ${nodeVersion}`);
        
        // Check if package.json exists
        if (!fs.existsSync(path.join(this.projectRoot, 'package.json'))) {
            throw new Error('package.json not found');
        }
        
        // Check if main files exist
        const requiredFiles = ['main.js', 'renderer.js', 'preload.js', 'index.html'];
        for (const file of requiredFiles) {
            if (!fs.existsSync(path.join(this.projectRoot, file))) {
                throw new Error(`Required file not found: ${file}`);
            }
        }
        
        this.log('Environment verification completed');
    }

    async cleanBuildDirectory() {
        this.log('Cleaning build directory...');
        await this.runCommand('npm run clean', 'Clean previous build');
    }

    async installDependencies() {
        this.log('Installing dependencies...');
        await this.runCommand('npm ci', 'Install dependencies');
    }

    async runSecurityAudit() {
        this.log('Running security audit...');
        try {
            await this.runCommand('npm audit --audit-level=high', 'Security audit');
        } catch (error) {
            this.log('Security audit found issues. Please review.', 'WARNING');
            // Don't fail build for audit issues, just warn
        }
    }

    async setProductionEnvironment() {
        this.log('Setting production environment...');
        
        // Create .env.production if it doesn't exist
        const envProdPath = path.join(this.projectRoot, '.env.production');
        if (!fs.existsSync(envProdPath)) {
            const envContent = `NODE_ENV=production
ELECTRON_IS_DEV=false
DEBUG=false
`;
            fs.writeFileSync(envProdPath, envContent);
            this.log('Created .env.production file');
        }
    }

    async buildApplication() {
        this.log('Building application...');
        await this.runCommand('npm run dist', 'Build application for distribution');
    }

    async generateChecksums() {
        this.log('Generating checksums...');
        
        if (!fs.existsSync(this.distPath)) {
            throw new Error('Distribution directory not found');
        }
        
        const files = fs.readdirSync(this.distPath);
        const checksums = {};
        
        for (const file of files) {
            const filePath = path.join(this.distPath, file);
            const stats = fs.statSync(filePath);
            
            if (stats.isFile() && file.endsWith('.exe')) {
                const fileBuffer = fs.readFileSync(filePath);
                const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
                checksums[file] = {
                    sha256: hash,
                    size: stats.size,
                    created: stats.birthtime.toISOString()
                };
                this.log(`Generated checksum for ${file}: ${hash}`);
            }
        }
        
        // Save checksums to file
        const checksumPath = path.join(this.distPath, 'checksums.json');
        fs.writeFileSync(checksumPath, JSON.stringify(checksums, null, 2));
        this.log('Checksums saved to checksums.json');
        
        return checksums;
    }

    async verifyBuildOutput() {
        this.log('Verifying build output...');
        
        const expectedFiles = [
            `${this.packageJson.build.productName} Setup ${this.packageJson.version}.exe`,
            'latest.yml'
        ];
        
        for (const file of expectedFiles) {
            const filePath = path.join(this.distPath, file);
            if (!fs.existsSync(filePath)) {
                throw new Error(`Expected build output not found: ${file}`);
            }
            this.log(`Verified: ${file}`);
        }
    }

    async generateBuildReport() {
        this.log('Generating build report...');
        
        const report = {
            buildTime: new Date().toISOString(),
            version: this.packageJson.version,
            nodeVersion: process.version,
            platform: process.platform,
            arch: process.arch,
            buildLog: this.buildLog,
            outputFiles: fs.readdirSync(this.distPath).filter(f => 
                fs.statSync(path.join(this.distPath, f)).isFile()
            )
        };
        
        const reportPath = path.join(this.distPath, 'build-report.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        this.log('Build report saved to build-report.json');
        
        return report;
    }

    async displaySummary(checksums, report) {
        console.log('\n' + '='.repeat(60));
        console.log('BUILD COMPLETED SUCCESSFULLY');
        console.log('='.repeat(60));
        console.log(`Version: ${this.packageJson.version}`);
        console.log(`Build Time: ${report.buildTime}`);
        console.log(`Output Directory: ${this.distPath}`);
        console.log('\nGenerated Files:');
        
        for (const file of report.outputFiles) {
            const filePath = path.join(this.distPath, file);
            const stats = fs.statSync(filePath);
            const sizeKB = Math.round(stats.size / 1024);
            console.log(`  - ${file} (${sizeKB} KB)`);
            
            if (checksums[file]) {
                console.log(`    SHA256: ${checksums[file].sha256}`);
            }
        }
        
        console.log('\nNext Steps:');
        console.log('1. Test the installer on a clean Windows machine');
        console.log('2. Run virus scan on the executable');
        console.log('3. Verify digital signature (if code signing is configured)');
        console.log('4. Upload to distribution platform');
        console.log('5. Update documentation with new version info');
        console.log('\n' + '='.repeat(60));
    }

    async build() {
        try {
            this.log('Starting KaDeDe Toolkit distribution build...');
            
            await this.verifyEnvironment();
            await this.cleanBuildDirectory();
            await this.installDependencies();
            await this.runSecurityAudit();
            await this.setProductionEnvironment();
            await this.buildApplication();
            await this.verifyBuildOutput();
            
            const checksums = await this.generateChecksums();
            const report = await this.generateBuildReport();
            
            await this.displaySummary(checksums, report);
            
            this.log('Distribution build completed successfully!');
            return true;
            
        } catch (error) {
            this.log(`Build failed: ${error.message}`, 'ERROR');
            console.error('\nBuild failed. Check the logs above for details.');
            return false;
        }
    }
}

// Run the build if this script is executed directly
if (require.main === module) {
    const builder = new DistributionBuilder();
    builder.build().then(success => {
        process.exit(success ? 0 : 1);
    });
}

module.exports = DistributionBuilder;