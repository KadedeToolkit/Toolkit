#!/usr/bin/env node

/**
 * Script untuk mengunggah latest.yml ke GitHub release yang sudah ada
 * Diperlukan untuk sistem auto-update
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

class LatestYmlUploader {
    constructor() {
        this.packageJson = JSON.parse(fs.readFileSync(CONFIG.packageJsonPath, 'utf8'));
        this.version = this.packageJson.version;
        this.tagName = `v${this.version}`;
        this.latestYmlPath = path.join(CONFIG.distDir, 'latest.yml');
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
        
        // Check if latest.yml exists
        if (!fs.existsSync(this.latestYmlPath)) {
            throw new Error(`latest.yml not found: ${this.latestYmlPath}`);
        }
        
        this.log('✅ Prerequisites check passed', 'success');
    }

    async uploadLatestYml() {
        this.log(`Uploading latest.yml to release ${this.tagName}...`);
        
        try {
            // Use curl to upload the file to GitHub release
            const uploadUrl = `https://uploads.github.com/repos/${CONFIG.repoOwner}/${CONFIG.repoName}/releases`;
            
            // First, get the release ID
            const getReleaseCmd = `curl -s -H "Authorization: token ${process.env.GH_TOKEN}" https://api.github.com/repos/${CONFIG.repoOwner}/${CONFIG.repoName}/releases/tags/${this.tagName}`;
            
            this.log('Getting release information...');
            const releaseResponse = execSync(getReleaseCmd, { encoding: 'utf8' });
            const releaseData = JSON.parse(releaseResponse);
            
            if (!releaseData.id) {
                throw new Error(`Release ${this.tagName} not found`);
            }
            
            const releaseId = releaseData.id;
            this.log(`Found release ID: ${releaseId}`);
            
            // Check if latest.yml already exists in the release
            const assets = releaseData.assets || [];
            const existingAsset = assets.find(asset => asset.name === 'latest.yml');
            
            if (existingAsset) {
                this.log('latest.yml already exists, deleting old version...');
                const deleteCmd = `curl -X DELETE -H "Authorization: token ${process.env.GH_TOKEN}" https://api.github.com/repos/${CONFIG.repoOwner}/${CONFIG.repoName}/releases/assets/${existingAsset.id}`;
                execSync(deleteCmd);
                this.log('Old latest.yml deleted');
            }
            
            // Upload the new latest.yml
            const uploadCmd = `curl -X POST -H "Authorization: token ${process.env.GH_TOKEN}" -H "Content-Type: application/x-yaml" --data-binary @"${this.latestYmlPath}" "${uploadUrl}/${releaseId}/assets?name=latest.yml"`;
            
            this.log('Uploading latest.yml...');
            const uploadResponse = execSync(uploadCmd, { encoding: 'utf8' });
            const uploadData = JSON.parse(uploadResponse);
            
            if (uploadData.id) {
                this.log(`✅ latest.yml uploaded successfully!`, 'success');
                this.log(`Asset ID: ${uploadData.id}`);
                this.log(`Download URL: ${uploadData.browser_download_url}`);
            } else {
                throw new Error('Upload failed: ' + uploadResponse);
            }
            
        } catch (error) {
            this.log(`❌ Upload failed: ${error.message}`, 'error');
            throw error;
        }
    }

    async run() {
        try {
            this.log(`Starting latest.yml upload for version ${this.version}`);
            
            this.checkPrerequisites();
            await this.uploadLatestYml();
            
            this.log('🎉 Upload completed successfully!', 'success');
            this.log('Auto-update system should now work properly.');
            
        } catch (error) {
            this.log(`❌ Upload failed: ${error.message}`, 'error');
            process.exit(1);
        }
    }
}

// Run if called directly
if (require.main === module) {
    const uploader = new LatestYmlUploader();
    uploader.run();
}

module.exports = LatestYmlUploader;