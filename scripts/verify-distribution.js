const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

/**
 * Script untuk verifikasi distribusi KaDeDe Toolkit
 * Memastikan file build aman dan siap untuk distribusi
 */

class DistributionVerifier {
    constructor() {
        this.projectRoot = path.join(__dirname, '..');
        this.distPath = path.join(this.projectRoot, 'dist');
        this.packageJson = require(path.join(this.projectRoot, 'package.json'));
        this.verificationResults = {
            passed: [],
            failed: [],
            warnings: []
        };
    }

    log(message, type = 'INFO') {
        const timestamp = new Date().toISOString();
        console.log(`[${timestamp}] [${type}] ${message}`);
    }

    addResult(test, passed, message) {
        const result = { test, message, timestamp: new Date().toISOString() };
        if (passed) {
            this.verificationResults.passed.push(result);
            this.log(`✅ ${test}: ${message}`, 'PASS');
        } else {
            this.verificationResults.failed.push(result);
            this.log(`❌ ${test}: ${message}`, 'FAIL');
        }
    }

    addWarning(test, message) {
        const result = { test, message, timestamp: new Date().toISOString() };
        this.verificationResults.warnings.push(result);
        this.log(`⚠️  ${test}: ${message}`, 'WARN');
    }

    async verifyDistributionExists() {
        const exists = fs.existsSync(this.distPath);
        this.addResult(
            'Distribution Directory',
            exists,
            exists ? 'Distribution directory found' : 'Distribution directory not found'
        );
        return exists;
    }

    async verifyRequiredFiles() {
        const expectedFiles = [
            `${this.packageJson.build.productName} Setup ${this.packageJson.version}.exe`,
            'latest.yml'
        ];

        let allFilesExist = true;
        for (const file of expectedFiles) {
            const filePath = path.join(this.distPath, file);
            const exists = fs.existsSync(filePath);
            this.addResult(
                `Required File: ${file}`,
                exists,
                exists ? 'File exists' : 'File missing'
            );
            if (!exists) allFilesExist = false;
        }

        return allFilesExist;
    }

    async verifyFileIntegrity() {
        const checksumPath = path.join(this.distPath, 'checksums.json');
        if (!fs.existsSync(checksumPath)) {
            this.addWarning('File Integrity', 'Checksums file not found. Run build-distribution.js to generate.');
            return false;
        }

        const checksums = JSON.parse(fs.readFileSync(checksumPath, 'utf8'));
        let integrityPassed = true;

        for (const [filename, expectedChecksum] of Object.entries(checksums)) {
            const filePath = path.join(this.distPath, filename);
            if (fs.existsSync(filePath)) {
                const fileBuffer = fs.readFileSync(filePath);
                const actualHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
                
                const matches = actualHash === expectedChecksum.sha256;
                this.addResult(
                    `File Integrity: ${filename}`,
                    matches,
                    matches ? 'Checksum verified' : `Checksum mismatch. Expected: ${expectedChecksum.sha256}, Got: ${actualHash}`
                );
                if (!matches) integrityPassed = false;
            }
        }

        return integrityPassed;
    }

    async verifyExecutableProperties() {
        const exeFiles = fs.readdirSync(this.distPath)
            .filter(file => file.endsWith('.exe'))
            .map(file => path.join(this.distPath, file));

        for (const exePath of exeFiles) {
            const stats = fs.statSync(exePath);
            const filename = path.basename(exePath);

            // Check file size (should be reasonable, not too small or too large)
            const sizeMB = stats.size / (1024 * 1024);
            const sizeOk = sizeMB > 50 && sizeMB < 500; // Between 50MB and 500MB
            this.addResult(
                `Executable Size: ${filename}`,
                sizeOk,
                `Size: ${sizeMB.toFixed(2)}MB ${sizeOk ? '(reasonable)' : '(suspicious)'}`
            );

            // Check if file is executable
            try {
                fs.accessSync(exePath, fs.constants.F_OK | fs.constants.R_OK);
                this.addResult(
                    `Executable Access: ${filename}`,
                    true,
                    'File is accessible'
                );
            } catch (error) {
                this.addResult(
                    `Executable Access: ${filename}`,
                    false,
                    `File access error: ${error.message}`
                );
            }
        }
    }

    async verifyCodeSigning() {
        const exeFiles = fs.readdirSync(this.distPath)
            .filter(file => file.endsWith('.exe'))
            .map(file => path.join(this.distPath, file));

        for (const exePath of exeFiles) {
            const filename = path.basename(exePath);
            try {
                // Try to verify signature using Windows signtool (if available)
                execSync(`signtool verify /pa "${exePath}"`, { stdio: 'pipe' });
                this.addResult(
                    `Code Signing: ${filename}`,
                    true,
                    'Digital signature verified'
                );
            } catch (error) {
                this.addWarning(
                    `Code Signing: ${filename}`,
                    'No digital signature found. Consider code signing for production distribution.'
                );
            }
        }
    }

    async verifySecurityConfiguration() {
        // Check if production environment is set
        const envProdPath = path.join(this.projectRoot, '.env.production');
        const hasEnvProd = fs.existsSync(envProdPath);
        this.addResult(
            'Production Environment',
            hasEnvProd,
            hasEnvProd ? 'Production environment file exists' : 'Production environment file missing'
        );

        // Check if debug configuration is set to production mode
        const debugConfigPath = path.join(this.projectRoot, 'config', 'debug.json');
        if (fs.existsSync(debugConfigPath)) {
            const debugConfig = JSON.parse(fs.readFileSync(debugConfigPath, 'utf8'));
            const isProductionReady = !debugConfig.debugMode || debugConfig.enableSecurityMeasures;
            this.addResult(
                'Debug Configuration',
                isProductionReady,
                isProductionReady ? 'Debug configuration is production-ready' : 'Debug mode is enabled - not recommended for production'
            );
        }

        // Check if sensitive files are excluded from build
        const sensitiveFiles = ['.env', 'firebase-config.json', 'debug.json'];
        const buildConfig = this.packageJson.build;
        let excludedProperly = true;

        for (const file of sensitiveFiles) {
            const isExcluded = buildConfig.files && buildConfig.files.includes(`!${file}`);
            if (!isExcluded && file !== 'firebase-config.json') { // firebase-config.json is needed
                this.addWarning(
                    'Sensitive Files',
                    `${file} might be included in build. Consider excluding it.`
                );
                excludedProperly = false;
            }
        }

        if (excludedProperly) {
            this.addResult(
                'Sensitive Files',
                true,
                'Sensitive files properly excluded from build'
            );
        }
    }

    async verifyUpdateConfiguration() {
        const updateConfigPath = path.join(this.projectRoot, 'app-update.yml');
        const hasUpdateConfig = fs.existsSync(updateConfigPath);
        this.addResult(
            'Update Configuration',
            hasUpdateConfig,
            hasUpdateConfig ? 'Auto-update configuration found' : 'Auto-update configuration missing'
        );

        if (hasUpdateConfig) {
            const latestYmlPath = path.join(this.distPath, 'latest.yml');
            const hasLatestYml = fs.existsSync(latestYmlPath);
            this.addResult(
                'Update Metadata',
                hasLatestYml,
                hasLatestYml ? 'Update metadata file generated' : 'Update metadata file missing'
            );
        }
    }

    async generateVerificationReport() {
        const report = {
            verificationTime: new Date().toISOString(),
            version: this.packageJson.version,
            results: this.verificationResults,
            summary: {
                totalTests: this.verificationResults.passed.length + this.verificationResults.failed.length,
                passed: this.verificationResults.passed.length,
                failed: this.verificationResults.failed.length,
                warnings: this.verificationResults.warnings.length,
                overallStatus: this.verificationResults.failed.length === 0 ? 'PASSED' : 'FAILED'
            }
        };

        const reportPath = path.join(this.distPath, 'verification-report.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        this.log('Verification report saved to verification-report.json');

        return report;
    }

    async displaySummary(report) {
        console.log('\n' + '='.repeat(60));
        console.log('DISTRIBUTION VERIFICATION SUMMARY');
        console.log('='.repeat(60));
        console.log(`Overall Status: ${report.summary.overallStatus}`);
        console.log(`Version: ${this.packageJson.version}`);
        console.log(`Verification Time: ${report.verificationTime}`);
        console.log(`\nResults:`);
        console.log(`  ✅ Passed: ${report.summary.passed}`);
        console.log(`  ❌ Failed: ${report.summary.failed}`);
        console.log(`  ⚠️  Warnings: ${report.summary.warnings}`);

        if (report.summary.failed > 0) {
            console.log('\nFailed Tests:');
            for (const failure of this.verificationResults.failed) {
                console.log(`  - ${failure.test}: ${failure.message}`);
            }
        }

        if (report.summary.warnings > 0) {
            console.log('\nWarnings:');
            for (const warning of this.verificationResults.warnings) {
                console.log(`  - ${warning.test}: ${warning.message}`);
            }
        }

        if (report.summary.overallStatus === 'PASSED') {
            console.log('\n🎉 Distribution is ready for release!');
            console.log('\nRecommended next steps:');
            console.log('1. Test installation on clean Windows machine');
            console.log('2. Run antivirus scan on executable files');
            console.log('3. Upload to distribution platform');
            console.log('4. Notify users of new release');
        } else {
            console.log('\n❌ Distribution has issues that need to be resolved before release.');
            console.log('Please fix the failed tests and run verification again.');
        }

        console.log('\n' + '='.repeat(60));
    }

    async verify() {
        try {
            this.log('Starting KaDeDe Toolkit distribution verification...');

            await this.verifyDistributionExists();
            await this.verifyRequiredFiles();
            await this.verifyFileIntegrity();
            await this.verifyExecutableProperties();
            await this.verifyCodeSigning();
            await this.verifySecurityConfiguration();
            await this.verifyUpdateConfiguration();

            const report = await this.generateVerificationReport();
            await this.displaySummary(report);

            return report.summary.overallStatus === 'PASSED';

        } catch (error) {
            this.log(`Verification failed: ${error.message}`, 'ERROR');
            console.error('\nVerification failed. Check the logs above for details.');
            return false;
        }
    }
}

// Run the verification if this script is executed directly
if (require.main === module) {
    const verifier = new DistributionVerifier();
    verifier.verify().then(success => {
        process.exit(success ? 0 : 1);
    });
}

module.exports = DistributionVerifier;