# Pinterest Downloader Module

A comprehensive Pinterest content downloader module for the KaDeDe Toolkit. This module allows you to download images, videos, and other content from Pinterest pins, boards, user profiles, and search results.

## Features

### Content Types Supported
- **Single Pins**: Download individual Pinterest pins
- **Boards**: Download all pins from a Pinterest board
- **User Profiles**: Download pins from a user's profile
- **Search Results**: Download pins from Pinterest search queries

### Download Options
- **Multiple Quality Options**: Original, high, medium, low quality

- **Duplicate Detection**: Skip existing files to avoid duplicates
- **Batch Downloads**: Process multiple URLs simultaneously
- **Progress Tracking**: Real-time download progress monitoring

### Advanced Features
- **Metadata Preservation**: Save pin descriptions, tags, and other metadata
- **Custom User Agents**: Configurable request headers
- **Rate Limiting**: Respectful downloading with configurable delays
- **Retry Logic**: Automatic retry on failed downloads
- **Download History**: Track all downloaded content
- **Export/Import**: Backup and restore download history

## Installation

The Pinterest Downloader module is part of the KaDeDe Toolkit and doesn't require separate installation. All dependencies are included in the main toolkit.

## Usage

### Basic Usage

1. **Open the Pinterest Downloader**
   - Launch KaDeDe Toolkit
   - Navigate to the Pinterest Downloader module

2. **Analyze Content**
   - Enter a Pinterest URL in the input field
   - Click "Analyze" to preview the content
   - Review the detected pins/content

3. **Configure Download Settings**
   - Set download location
   - Choose image quality


4. **Start Download**
   - Select items to download
   - Click "Start Download"
   - Monitor progress in real-time

### Supported URL Formats

```
# Single Pin
https://www.pinterest.com/pin/123456789/
https://pinterest.com/pin/123456789/

# Board
https://www.pinterest.com/username/board-name/
https://pinterest.com/username/board-name/

# User Profile
https://www.pinterest.com/username/
https://pinterest.com/username/pins/

# Search Results
https://www.pinterest.com/search/pins/?q=search-term
```

### Bulk Downloads

1. Switch to "Bulk URLs" mode
2. Enter multiple URLs (one per line)
3. Or load URLs from a text file
4. Click "Analyze Bulk" to process all URLs
5. Review and select content to download



## Configuration

### General Settings

- **Default Download Location**: Set the default folder for downloads
- **Image Quality**: Choose default quality (original, high, medium, low)

- **Skip Existing Files**: Avoid re-downloading existing files

### Advanced Settings

- **Concurrent Downloads**: Number of simultaneous downloads (1-10)
- **Request Timeout**: Timeout for network requests (seconds)
- **Max Retries**: Number of retry attempts for failed downloads
- **Request Delay**: Delay between requests (milliseconds)
- **Custom User Agent**: Override default browser identification
- **Enable Logging**: Detailed logging for troubleshooting
- **Save Metadata**: Include pin metadata in downloads

## Download History

The module maintains a comprehensive history of all downloads:

- **Thumbnail Preview**: Visual preview of downloaded content
- **Source URL**: Original Pinterest URL
- **Title**: Pin or content title
- **Type**: Content type (pin, board, user, search)
- **Status**: Download status (completed, failed)
- **Date**: Download timestamp
- **Actions**: Open file, show in folder, delete from history

### History Management

- **Filter by Status**: Show only completed or failed downloads
- **Filter by Type**: Filter by content type
- **Filter by Date**: Show downloads from specific time periods
- **Search**: Find downloads by URL or title
- **Export**: Save history to CSV file
- **Clear**: Remove all history entries

## Technical Details

### File Structure

```
pinterest-downloader/
├── index.js              # Main module entry point
├── pinterest-downloader.js # Core download logic
├── ui.html              # User interface
├── styles.css           # Styling
├── script.js            # UI JavaScript
└── README.md            # Documentation
```

### Dependencies

- **Node.js**: Runtime environment
- **Electron**: Desktop application framework
- **SQLite**: Local database for history
- **Axios**: HTTP client for requests
- **Cheerio**: HTML parsing
- **Path/FS**: File system operations

### Data Storage

- **Settings**: Stored in `settings.json`
- **History**: SQLite database (`history.db`)
- **Downloads**: User-specified location
- **Metadata**: JSON files alongside downloads (optional)

## Troubleshooting

### Common Issues

1. **"Failed to analyze URL"**
   - Check if the URL is valid and accessible
   - Ensure internet connection is stable
   - Try with a different Pinterest URL

2. **"Download failed"**
   - Check available disk space
   - Verify download location permissions
   - Check if the content is still available on Pinterest

3. **"Rate limited"**
   - Increase request delay in settings
   - Reduce concurrent downloads
   - Wait before retrying

4. **"No content found"**
   - URL might be private or deleted
   - Board might be empty
   - Search query might have no results

### Debug Mode

Enable detailed logging in settings to get more information about issues:

1. Go to Settings tab
2. Enable "Enable Logging"
3. Check console output for detailed error messages
4. Check log files in the application data folder

## Limitations

- **Rate Limiting**: Pinterest may limit request frequency
- **Private Content**: Cannot access private boards or pins
- **Login Required**: Some content may require Pinterest login
- **Content Changes**: Pinterest may change their structure, affecting functionality
- **Geographic Restrictions**: Some content may not be available in all regions

## Legal Considerations

- **Respect Copyright**: Only download content you have permission to use
- **Personal Use**: Downloads should be for personal use only
- **Terms of Service**: Comply with Pinterest's Terms of Service
- **Attribution**: Give proper credit to original creators when using content

## Updates and Maintenance

The Pinterest Downloader module is regularly updated to:

- Fix compatibility issues with Pinterest changes
- Add new features and improvements
- Enhance performance and reliability
- Address security concerns

Check for updates through the main KaDeDe Toolkit update system.

## Support

For issues, questions, or feature requests:

1. Check this documentation first
2. Look for similar issues in the troubleshooting section
3. Enable debug logging to gather more information
4. Contact support through the main KaDeDe Toolkit channels

## Version History

### v1.0.0 (Initial Release)
- Basic Pinterest pin downloading
- Single URL analysis and download
- Basic settings and history

### v1.1.0 (Planned)
- Board and user profile support
- Bulk URL processing
- Advanced filtering options
- Metadata preservation

### v1.2.0 (Planned)
- Search result downloading
- Enhanced UI/UX
- Performance optimizations
- Additional export formats