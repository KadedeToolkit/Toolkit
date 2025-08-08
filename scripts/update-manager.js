/**
 * Script untuk mengelola update records di Firebase
 * Usage: node scripts/update-manager.js [command] [options]
 */

const firebaseAdminService = require('../firebase-admin-service');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class UpdateRecordManager {
  constructor() {
    this.initFirebase();
  }

  async initFirebase() {
    const result = firebaseAdminService.initialize();
    if (!result.success) {
      console.error('❌ Firebase initialization failed:', result.error);
      process.exit(1);
    }
    console.log('✅ Firebase initialized successfully');
  }

  /**
   * Create new update record di Firebase
   */
  async createUpdateRecord(options) {
    try {
      const {
        version,
        downloadUrl,
        filePath,
        releaseNotes = '',
        channel = 'latest',
        isStable = true,
        forceUpdate = false,
        rolloutPercentage = 100,
        targetPlatforms = ['win32', 'darwin', 'linux'],
      } = options;

      // Validate required fields
      if (!version) {
        throw new Error('Version is required');
      }

      if (!downloadUrl && !filePath) {
        throw new Error('Either downloadUrl or filePath is required');
      }

      // Calculate file size and checksum if filePath provided
      let fileSize = 0;
      let checksum = '';

      if (filePath && fs.existsSync(filePath)) {
        const stats = fs.statSync(filePath);
        fileSize = stats.size;

        // Calculate SHA256 checksum
        const fileBuffer = fs.readFileSync(filePath);
        checksum = 'sha256:' + crypto.createHash('sha256').update(fileBuffer).digest('hex');

        console.log('📊 File analysis:');
        console.log('   Size:', this.formatBytes(fileSize));
        console.log('   Checksum:', checksum);
      }

      // Create update record
      const updateRecord = {
        version,
        releaseDate: new Date().toISOString(),
        downloadUrl: downloadUrl || '',
        fileSize,
        checksum,
        releaseNotes,
        isStable,
        channel,
        targetPlatforms,
        minimumVersion: this.calculateMinimumVersion(version),
        forceUpdate,
        rolloutPercentage,
        metadata: {
          buildNumber: this.generateBuildNumber(),
          buildDate: new Date().toISOString(),
          createdBy: process.env.USER || process.env.USERNAME || 'system',
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Save to Firebase
      const db = firebaseAdminService.db;
      const docRef = await db.collection('app_updates').add(updateRecord);

      console.log('✅ Update record created successfully!');
      console.log('📋 Record details:');
      console.log('   ID:', docRef.id);
      console.log('   Version:', version);
      console.log('   Channel:', channel);
      console.log('   Rollout:', rolloutPercentage + '%');
      console.log('   Platforms:', targetPlatforms.join(', '));

      return { success: true, id: docRef.id, record: updateRecord };
    } catch (error) {
      console.error('❌ Error creating update record:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * List all update records
   */
  async listUpdateRecords(options = {}) {
    try {
      const { channel, limit = 10, platform } = options;

      const db = firebaseAdminService.db;
      let query = db.collection('app_updates');

      if (channel) {
        query = query.where('channel', '==', channel);
      }

      if (platform) {
        query = query.where('targetPlatforms', 'array-contains', platform);
      }

      query = query.orderBy('releaseDate', 'desc').limit(limit);

      const snapshot = await query.get();

      if (snapshot.empty) {
        console.log('📭 No update records found');
        return [];
      }

      console.log('📋 Update Records:');
      console.log('='.repeat(80));

      const records = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        records.push({ id: doc.id, ...data });

        console.log(`ID: ${doc.id}`);
        console.log(`Version: ${data.version} (${data.channel})`);
        console.log(`Release Date: ${new Date(data.releaseDate).toLocaleString()}`);
        console.log(`Platforms: ${data.targetPlatforms.join(', ')}`);
        console.log(`Rollout: ${data.rolloutPercentage}%`);
        console.log(`Stable: ${data.isStable ? 'Yes' : 'No'}`);
        console.log(`Size: ${this.formatBytes(data.fileSize)}`);
        console.log('-'.repeat(80));
      });

      return records;
    } catch (error) {
      console.error('❌ Error listing update records:', error);
      return [];
    }
  }

  /**
   * Update rollout percentage
   */
  async updateRollout(recordId, percentage) {
    try {
      if (percentage < 0 || percentage > 100) {
        throw new Error('Rollout percentage must be between 0 and 100');
      }

      const db = firebaseAdminService.db;
      const docRef = db.collection('app_updates').doc(recordId);

      await docRef.update({
        rolloutPercentage: percentage,
        updatedAt: new Date().toISOString(),
      });

      console.log(`✅ Rollout updated to ${percentage}% for record ${recordId}`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error updating rollout:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Disable update (emergency rollback)
   */
  async disableUpdate(recordId) {
    try {
      const db = firebaseAdminService.db;
      const docRef = db.collection('app_updates').doc(recordId);

      await docRef.update({
        isStable: false,
        rolloutPercentage: 0,
        updatedAt: new Date().toISOString(),
        disabledAt: new Date().toISOString(),
      });

      console.log(`🛑 Update ${recordId} has been disabled`);
      return { success: true };
    } catch (error) {
      console.error('❌ Error disabling update:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get update statistics
   */
  async getUpdateStatistics(recordId) {
    try {
      const db = firebaseAdminService.db;

      // Get update record
      const updateDoc = await db.collection('app_updates').doc(recordId).get();
      if (!updateDoc.exists) {
        throw new Error('Update record not found');
      }

      const updateData = updateDoc.data();

      // Get update logs
      const logsSnapshot = await db
        .collection('update_logs')
        .where('toVersion', '==', updateData.version)
        .get();

      const stats = {
        version: updateData.version,
        totalAttempts: 0,
        successful: 0,
        failed: 0,
        inProgress: 0,
        platforms: {},
        errors: {},
      };

      logsSnapshot.forEach((doc) => {
        const log = doc.data();
        stats.totalAttempts++;

        // Count by status
        if (log.updateStatus === 'success') {
          stats.successful++;
        } else if (log.updateStatus === 'failed') {
          stats.failed++;

          // Count errors
          const error = log.errorMessage || 'Unknown error';
          stats.errors[error] = (stats.errors[error] || 0) + 1;
        } else {
          stats.inProgress++;
        }

        // Count by platform
        const platform = log.platform || 'unknown';
        if (!stats.platforms[platform]) {
          stats.platforms[platform] = { total: 0, success: 0, failed: 0 };
        }
        stats.platforms[platform].total++;
        if (log.updateStatus === 'success') {
          stats.platforms[platform].success++;
        } else if (log.updateStatus === 'failed') {
          stats.platforms[platform].failed++;
        }
      });

      // Calculate success rate
      stats.successRate =
        stats.totalAttempts > 0 ? Math.round((stats.successful / stats.totalAttempts) * 100) : 0;

      console.log('📊 Update Statistics:');
      console.log('='.repeat(50));
      console.log(`Version: ${stats.version}`);
      console.log(`Total Attempts: ${stats.totalAttempts}`);
      console.log(`Successful: ${stats.successful}`);
      console.log(`Failed: ${stats.failed}`);
      console.log(`In Progress: ${stats.inProgress}`);
      console.log(`Success Rate: ${stats.successRate}%`);

      if (Object.keys(stats.platforms).length > 0) {
        console.log('\n📱 Platform Breakdown:');
        Object.entries(stats.platforms).forEach(([platform, data]) => {
          const rate = data.total > 0 ? Math.round((data.success / data.total) * 100) : 0;
          console.log(`  ${platform}: ${data.success}/${data.total} (${rate}%)`);
        });
      }

      if (Object.keys(stats.errors).length > 0) {
        console.log('\n❌ Common Errors:');
        Object.entries(stats.errors)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 5)
          .forEach(([error, count]) => {
            console.log(`  ${error}: ${count} times`);
          });
      }

      return stats;
    } catch (error) {
      console.error('❌ Error getting update statistics:', error);
      return null;
    }
  }

  /**
   * Helper: Format bytes to human readable
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Helper: Calculate minimum version (previous major.minor)
   */
  calculateMinimumVersion(version) {
    const parts = version.split('.');
    if (parts.length >= 2) {
      const patch = parseInt(parts[2] || '0');
      if (patch > 0) {
        return `${parts[0]}.${parts[1]}.${patch - 1}`;
      }
    }
    return version;
  }

  /**
   * Helper: Generate build number
   */
  generateBuildNumber() {
    return Math.floor(Date.now() / 1000); // Unix timestamp
  }
}

// CLI Interface
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];

  const manager = new UpdateRecordManager();

  // Wait for Firebase initialization
  setTimeout(async () => {
    try {
      switch (command) {
        case 'create': {
          const version = args[1];
          const downloadUrl = args[2];
          const filePath = args[3];

          if (!version) {
            console.error(
              'Usage: node update-manager.js create <version> [downloadUrl] [filePath]',
            );
            process.exit(1);
          }

          await manager.createUpdateRecord({
            version,
            downloadUrl,
            filePath,
            releaseNotes: 'Created via CLI',
          });
          break;
        }

        case 'list': {
          const channel = args[1];
          const platform = args[2];
          await manager.listUpdateRecords({ channel, platform });
          break;
        }

        case 'rollout': {
          const recordId = args[1];
          const percentage = parseInt(args[2]);

          if (!recordId || isNaN(percentage)) {
            console.error('Usage: node update-manager.js rollout <recordId> <percentage>');
            process.exit(1);
          }

          await manager.updateRollout(recordId, percentage);
          break;
        }

        case 'disable': {
          const disableId = args[1];

          if (!disableId) {
            console.error('Usage: node update-manager.js disable <recordId>');
            process.exit(1);
          }

          await manager.disableUpdate(disableId);
          break;
        }

        case 'stats': {
          const statsId = args[1];

          if (!statsId) {
            console.error('Usage: node update-manager.js stats <recordId>');
            process.exit(1);
          }

          await manager.getUpdateStatistics(statsId);
          break;
        }

        default:
          console.log('Available commands:');
          console.log('  create <version> [downloadUrl] [filePath] - Create new update record');
          console.log('  list [channel] [platform]                 - List update records');
          console.log('  rollout <recordId> <percentage>            - Update rollout percentage');
          console.log('  disable <recordId>                        - Disable update (emergency)');
          console.log('  stats <recordId>                          - Get update statistics');
          break;
      }
    } catch (error) {
      console.error('❌ Command failed:', error.message);
      process.exit(1);
    }
  }, 1000);
}

module.exports = UpdateRecordManager;
