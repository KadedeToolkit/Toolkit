# KaDeDe Toolkit Update System

## Overview
KaDeDe Toolkit now includes an automatic update system that allows users to manually check for, download, and install updates through the application interface.

## Features
- **Manual Update Checking**: Users can manually check for updates via the Settings menu
- **Download Progress**: Real-time download progress with speed and size information
- **Safe Installation**: Updates are installed after user confirmation with application restart
- **Update Notifications**: In-app notifications for update status
- **Cancellable Downloads**: Users can cancel downloads in progress

## How to Use

### For Users
1. Open KaDeDe Toolkit
2. Navigate to **Settings** section
3. Scroll down to **Application Settings**
4. Find the **App Updates** section
5. Click **"Check for Updates"** button
6. If an update is available:
   - Click **"Download Update"** to start downloading
   - Monitor the download progress
   - Click **"Install Update"** when download completes
   - Confirm the installation (app will restart)

### Update Process Flow
1. **Check**: Manual check for available updates
2. **Download**: Download update package with progress tracking
3. **Install**: Install update with application restart

## For Developers

### Publishing Updates
1. Update version in `package.json`
2. Commit and tag the release:
   ```bash
   git add .
   git commit -m "Release v1.0.1"
   git tag v1.0.1
   git push origin main --tags
   ```
3. Build and publish:
   ```bash
   npm run release
   ```

### Configuration Files
- `app-update.yml`: Update server configuration
- `package.json`: Build and publish settings
- `updater/auto-updater.js`: Update manager implementation

### GitHub Setup
1. Update `package.json` and `app-update.yml` with your GitHub repository details:
   ```json
   "publish": {
     "provider": "github",
     "owner": "your-github-username",
     "repo": "kadede-toolkit",
     "releaseType": "release"
   }
   ```

2. Set up GitHub token for publishing:
   ```bash
   export GH_TOKEN="your-github-token"
   ```

### Update Channels
- **Stable**: Production releases (default)
- **Beta**: Pre-release testing
- **Alpha**: Development builds
- **LTS**: Long-term support versions

## Security
- All updates are verified with checksums
- HTTPS-only download connections
- Code signing verification (when configured)
- No automatic updates on startup

## Troubleshooting

### Common Issues
1. **Update check fails**: Check internet connection and GitHub repository access
2. **Download fails**: Verify sufficient disk space and network stability
3. **Installation fails**: Ensure application has write permissions

### Error Messages
- "Update error: Network timeout": Check internet connection
- "Update error: Insufficient disk space": Free up disk space
- "Update error: Permission denied": Run as administrator (if needed)

## Technical Details

### Files Modified
- `main.js`: Update manager integration
- `preload.js`: Update API exposure
- `renderer.js`: Update UI implementation
- `index.html`: Update interface elements
- `assets/css/pages/_settings.css`: Update styling

### Dependencies
- `electron-updater`: Core update functionality
- `electron-store`: Settings persistence

### Update State Management
The update system maintains state for:
- Checking status
- Available updates
- Download progress
- Installation readiness
- Error handling

## Best Practices
1. Always test updates in development environment
2. Use semantic versioning (semver)
3. Provide clear release notes
4. Test update process on different platforms
5. Monitor update success rates

## Future Enhancements
- Automatic update scheduling
- Delta updates for smaller downloads
- Rollback functionality
- Update analytics and monitoring
- Custom update servers