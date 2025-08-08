// modules/shared/database-utils.js

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const logger = require('./logger');

class DatabaseUtils extends EventEmitter {
  constructor(options = {}) {
    super();

    this.logger = logger.child({ module: 'DatabaseUtils' });

    const dbType = options.type || 'sqlite';
    this.config = {
      type: dbType, // sqlite, mysql, postgresql, mongodb
      host: options.host || 'localhost',
      port: options.port || this.getDefaultPort(dbType),
      database: options.database || 'kadede_toolkit',
      username: options.username || '',
      password: options.password || '',
      filename: options.filename || 'database.db', // for SQLite
      connectionLimit: options.connectionLimit || 10,
      acquireTimeout: options.acquireTimeout || 60000,
      timeout: options.timeout || 30000,
      ssl: options.ssl || false,
      debug: options.debug || false,
      ...options,
    };

    this.connection = null;
    this.connectionPool = null;
    this.queryCache = new Map();
    this.migrations = [];
    this.schemas = new Map();

    this.initializeDatabaseUtils();
  }

  /**
   * Get default port for database type
   * @private
   */
  getDefaultPort(type) {
    const ports = {
      mysql: 3306,
      postgresql: 5432,
      mongodb: 27017,
      sqlite: null,
    };

    return ports[type] || null;
  }

  /**
   * Initialize database utilities
   * @private
   */
  initializeDatabaseUtils() {
    try {
      // Setup database schemas
      this.setupSchemas();

      // Setup migrations
      this.setupMigrations();

      this.logger.info(`Database utilities initialized for ${this.config.type}`);
    } catch (error) {
      this.logger.error('Failed to initialize database utilities:', error);
      throw error;
    }
  }

  /**
   * Setup database schemas
   * @private
   */
  setupSchemas() {
    // Users table schema
    this.schemas.set('users', {
      tableName: 'users',
      columns: {
        id: { type: 'INTEGER', primaryKey: true, autoIncrement: true },
        username: { type: 'VARCHAR(255)', unique: true, notNull: true },
        email: { type: 'VARCHAR(255)', unique: true, notNull: true },
        password_hash: { type: 'VARCHAR(255)', notNull: true },
        role: { type: 'VARCHAR(50)', default: 'user' },
        active: { type: 'BOOLEAN', default: true },
        created_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
        updated_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
      },
      indexes: [
        { name: 'idx_users_username', columns: ['username'] },
        { name: 'idx_users_email', columns: ['email'] },
        { name: 'idx_users_role', columns: ['role'] },
      ],
    });

    // Settings table schema
    this.schemas.set('settings', {
      tableName: 'settings',
      columns: {
        id: { type: 'INTEGER', primaryKey: true, autoIncrement: true },
        key: { type: 'VARCHAR(255)', unique: true, notNull: true },
        value: { type: 'TEXT' },
        type: { type: 'VARCHAR(50)', default: 'string' },
        description: { type: 'TEXT' },
        created_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
        updated_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
      },
      indexes: [
        { name: 'idx_settings_key', columns: ['key'] },
        { name: 'idx_settings_type', columns: ['type'] },
      ],
    });

    // Logs table schema
    this.schemas.set('logs', {
      tableName: 'logs',
      columns: {
        id: { type: 'INTEGER', primaryKey: true, autoIncrement: true },
        level: { type: 'VARCHAR(20)', notNull: true },
        message: { type: 'TEXT', notNull: true },
        meta: { type: 'TEXT' }, // JSON string
        module: { type: 'VARCHAR(100)' },
        user_id: { type: 'INTEGER' },
        ip_address: { type: 'VARCHAR(45)' },
        user_agent: { type: 'TEXT' },
        created_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
      },
      indexes: [
        { name: 'idx_logs_level', columns: ['level'] },
        { name: 'idx_logs_module', columns: ['module'] },
        { name: 'idx_logs_user_id', columns: ['user_id'] },
        { name: 'idx_logs_created_at', columns: ['created_at'] },
      ],
    });

    // Files table schema
    this.schemas.set('files', {
      tableName: 'files',
      columns: {
        id: { type: 'INTEGER', primaryKey: true, autoIncrement: true },
        filename: { type: 'VARCHAR(255)', notNull: true },
        original_name: { type: 'VARCHAR(255)', notNull: true },
        path: { type: 'TEXT', notNull: true },
        size: { type: 'BIGINT', notNull: true },
        mime_type: { type: 'VARCHAR(100)' },
        hash: { type: 'VARCHAR(64)' }, // SHA-256 hash
        user_id: { type: 'INTEGER' },
        module: { type: 'VARCHAR(100)' },
        metadata: { type: 'TEXT' }, // JSON string
        created_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
        updated_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
      },
      indexes: [
        { name: 'idx_files_filename', columns: ['filename'] },
        { name: 'idx_files_hash', columns: ['hash'] },
        { name: 'idx_files_user_id', columns: ['user_id'] },
        { name: 'idx_files_module', columns: ['module'] },
      ],
    });
  }

  /**
   * Setup database migrations
   * @private
   */
  setupMigrations() {
    this.migrations = [
      {
        version: '001',
        name: 'create_initial_tables',
        up: async (db) => {
          await this.createTable(db, 'users');
          await this.createTable(db, 'settings');
          await this.createTable(db, 'logs');
          await this.createTable(db, 'files');
        },
        down: async (db) => {
          await this.dropTable(db, 'files');
          await this.dropTable(db, 'logs');
          await this.dropTable(db, 'settings');
          await this.dropTable(db, 'users');
        },
      },
      {
        version: '002',
        name: 'add_migration_table',
        up: async (db) => {
          const migrationSchema = {
            tableName: 'migrations',
            columns: {
              id: { type: 'INTEGER', primaryKey: true, autoIncrement: true },
              version: { type: 'VARCHAR(10)', unique: true, notNull: true },
              name: { type: 'VARCHAR(255)', notNull: true },
              executed_at: { type: 'TIMESTAMP', default: 'CURRENT_TIMESTAMP' },
            },
          };

          this.schemas.set('migrations', migrationSchema);
          await this.createTable(db, 'migrations');
        },
        down: async (db) => {
          await this.dropTable(db, 'migrations');
          this.schemas.delete('migrations');
        },
      },
    ];
  }

  /**
   * Connect to database
   * @returns {Promise<void>}
   */
  async connect() {
    try {
      this.logger.info(`Connecting to ${this.config.type} database`);

      switch (this.config.type) {
        case 'sqlite':
          await this.connectSQLite();
          break;
        case 'mysql':
          await this.connectMySQL();
          break;
        case 'postgresql':
          await this.connectPostgreSQL();
          break;
        case 'mongodb':
          await this.connectMongoDB();
          break;
        default:
          throw new Error(`Unsupported database type: ${this.config.type}`);
      }

      this.logger.info('Database connected successfully');
      this.emit('connected');
    } catch (error) {
      this.logger.error('Failed to connect to database:', error);
      this.emit('connection-error', error);
      throw error;
    }
  }

  /**
   * Connect to SQLite database
   * @private
   */
  async connectSQLite() {
    try {
      const sqlite3 = require('sqlite3').verbose();
      const dbPath = path.resolve(this.config.filename);

      // Ensure directory exists
      const dbDir = path.dirname(dbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      return new Promise((resolve, reject) => {
        this.connection = new sqlite3.Database(dbPath, (err) => {
          if (err) {
            this.logger.error('SQLite connection error:', err);
            reject(err);
          } else {
            // Set UTF-8 encoding to support Unicode characters
            this.connection.run("PRAGMA encoding = 'UTF-8'", (pragmaErr) => {
              if (pragmaErr) {
                this.logger.warn('Failed to set UTF-8 encoding:', pragmaErr);
              } else {
                this.logger.info('SQLite UTF-8 encoding enabled');
              }
            });
            
            // Set other useful pragmas for better Unicode support
            this.connection.run("PRAGMA foreign_keys = ON");
            this.connection.run("PRAGMA journal_mode = WAL");
            
            this.logger.info(`Connected to SQLite database: ${dbPath}`);
            resolve();
          }
        });
      });
    } catch (error) {
      this.logger.error('Failed to load sqlite3 package:', error);
      throw new Error('sqlite3 package is required for SQLite connections');
    }
  }

  /**
   * Connect to MySQL database
   * @private
   */
  async connectMySQL() {
    // Mock MySQL connection
    // In a real implementation, you would use mysql2 package
    this.connection = {
      type: 'mysql',
      host: this.config.host,
      port: this.config.port,
      database: this.config.database,
      connected: true,
    };
  }

  /**
   * Connect to PostgreSQL database
   * @private
   */
  async connectPostgreSQL() {
    // Mock PostgreSQL connection
    // In a real implementation, you would use pg package
    this.connection = {
      type: 'postgresql',
      host: this.config.host,
      port: this.config.port,
      database: this.config.database,
      connected: true,
    };
  }

  /**
   * Connect to MongoDB database
   * @private
   */
  async connectMongoDB() {
    // Mock MongoDB connection
    // In a real implementation, you would use mongodb package
    this.connection = {
      type: 'mongodb',
      host: this.config.host,
      port: this.config.port,
      database: this.config.database,
      connected: true,
    };
  }

  /**
   * Disconnect from database
   * @returns {Promise<void>}
   */
  async disconnect() {
    try {
      if (this.connection) {
        this.connection.connected = false;
        this.connection = null;
      }

      if (this.connectionPool) {
        this.connectionPool = null;
      }

      this.logger.info('Database disconnected');
      this.emit('disconnected');
    } catch (error) {
      this.logger.error('Failed to disconnect from database:', error);
      throw error;
    }
  }

  /**
   * Execute query
   * @param {string} query - SQL query
   * @param {Array} params - Query parameters
   * @param {Object} options - Query options
   * @returns {Promise<Object>} Query result
   */
  async query(query, params = [], options = {}) {
    try {
      if (!this.connection) {
        throw new Error('Database not connected');
      }

      this.logger.debug(`Executing query: ${query}`);

      // Check cache if enabled
      if (options.cache) {
        const cacheKey = this.getCacheKey(query, params);
        const cached = this.queryCache.get(cacheKey);

        if (cached && Date.now() - cached.timestamp < (options.cacheTime || 300000)) {
          this.logger.debug('Returning cached query result');
          return cached.result;
        }
      }

      // Execute query based on database type
      let result;
      switch (this.config.type) {
        case 'sqlite':
          result = await this.executeSQLiteQuery(query, params);
          break;
        case 'mysql':
          result = await this.executeMySQLQuery(query, params);
          break;
        case 'postgresql':
          result = await this.executePostgreSQLQuery(query, params);
          break;
        case 'mongodb':
          result = await this.executeMongoDBQuery(query, params);
          break;
        default:
          throw new Error(`Unsupported database type: ${this.config.type}`);
      }

      // Cache result if enabled
      if (options.cache) {
        const cacheKey = this.getCacheKey(query, params);
        this.queryCache.set(cacheKey, {
          result,
          timestamp: Date.now(),
        });
      }

      return result;
    } catch (error) {
      this.logger.error('Query execution failed:', error);
      throw error;
    }
  }

  /**
   * Execute SQLite query
   * @private
   */
  async executeSQLiteQuery(query, params) {
    if (!this.connection) {
      throw new Error('Database connection not established');
    }

    return new Promise((resolve, reject) => {
      this.logger.debug('Executing query:', query, 'with params:', params);
      
      // For SELECT queries
      if (query.trim().toUpperCase().startsWith('SELECT')) {
        this.connection.all(query, params, (err, rows) => {
          if (err) {
            this.logger.error('SQLite SELECT error:', err);
            reject(err);
          } else {
            this.logger.debug('SQLite SELECT result:', rows);
            resolve({
              rows: rows || [],
              rowCount: rows ? rows.length : 0,
              insertId: null,
              affectedRows: 0,
            });
          }
        });
      }
      // For INSERT, UPDATE, DELETE queries
      else {
        this.connection.run(query, params, function(err) {
          if (err) {
            this.logger.error('SQLite run error:', err);
            reject(err);
          } else {
            resolve({
              rows: [],
              rowCount: this.changes || 0,
              insertId: this.lastID || null,
              affectedRows: this.changes || 0,
            });
          }
        });
      }
    });
  }

  /**
   * Execute MySQL query
   * @private
   */
  async executeMySQLQuery(query, params) {
    // Mock MySQL query execution
    // In a real implementation, you would use mysql2 package
    return {
      rows: [],
      rowCount: 0,
      insertId: null,
      affectedRows: 0,
    };
  }

  /**
   * Execute PostgreSQL query
   * @private
   */
  async executePostgreSQLQuery(query, params) {
    // Mock PostgreSQL query execution
    // In a real implementation, you would use pg package
    return {
      rows: [],
      rowCount: 0,
      insertId: null,
      affectedRows: 0,
    };
  }

  /**
   * Execute MongoDB query
   * @private
   */
  async executeMongoDBQuery(query, params) {
    // Mock MongoDB query execution
    // In a real implementation, you would use mongodb package
    return {
      documents: [],
      documentCount: 0,
      insertedId: null,
      modifiedCount: 0,
    };
  }

  /**
   * Get cache key for query
   * @private
   */
  getCacheKey(query, params) {
    return JSON.stringify({ query, params });
  }

  /**
   * Create table
   * @param {Object} db - Database connection
   * @param {string} tableName - Table name
   * @returns {Promise<void>}
   */
  async createTable(db, tableName) {
    const schema = this.schemas.get(tableName);
    if (!schema) {
      throw new Error(`Schema not found for table: ${tableName}`);
    }

    const sql = this.generateCreateTableSQL(schema);
    await this.query(sql);

    // Create indexes
    if (schema.indexes) {
      for (const index of schema.indexes) {
        const indexSQL = this.generateCreateIndexSQL(tableName, index);
        await this.query(indexSQL);
      }
    }

    this.logger.info(`Table created: ${tableName}`);
  }

  /**
   * Drop table
   * @param {Object} db - Database connection
   * @param {string} tableName - Table name
   * @returns {Promise<void>}
   */
  async dropTable(db, tableName) {
    const sql = `DROP TABLE IF EXISTS ${tableName}`;
    await this.query(sql);

    this.logger.info(`Table dropped: ${tableName}`);
  }

  /**
   * Generate CREATE TABLE SQL
   * @private
   */
  generateCreateTableSQL(schema) {
    const columns = [];
    const constraints = [];

    for (const [columnName, columnDef] of Object.entries(schema.columns)) {
      let columnSQL = `${columnName} ${columnDef.type}`;

      if (columnDef.primaryKey) {
        columnSQL += ' PRIMARY KEY';
      }

      if (columnDef.autoIncrement) {
        columnSQL += ' AUTOINCREMENT';
      }

      if (columnDef.notNull) {
        columnSQL += ' NOT NULL';
      }

      if (columnDef.unique) {
        columnSQL += ' UNIQUE';
      }

      if (columnDef.default !== undefined) {
        if (
          typeof columnDef.default === 'string' &&
          columnDef.default.toUpperCase() === 'CURRENT_TIMESTAMP'
        ) {
          columnSQL += ` DEFAULT CURRENT_TIMESTAMP`;
        } else {
          columnSQL += ` DEFAULT '${columnDef.default}'`;
        }
      }

      columns.push(columnSQL);
    }

    const allColumns = [...columns, ...constraints].join(', ');
    return `CREATE TABLE IF NOT EXISTS ${schema.tableName} (${allColumns})`;
  }

  /**
   * Generate CREATE INDEX SQL
   * @private
   */
  generateCreateIndexSQL(tableName, index) {
    const columns = index.columns.join(', ');
    return `CREATE INDEX IF NOT EXISTS ${index.name} ON ${tableName} (${columns})`;
  }

  /**
   * Run migrations
   * @returns {Promise<void>}
   */
  async runMigrations() {
    try {
      this.logger.info('Running database migrations');

      // Get executed migrations
      const executedMigrations = await this.getExecutedMigrations();

      // Run pending migrations
      for (const migration of this.migrations) {
        if (!executedMigrations.includes(migration.version)) {
          this.logger.info(`Running migration: ${migration.name}`);

          await migration.up(this.connection);
          await this.recordMigration(migration);

          this.logger.info(`Migration completed: ${migration.name}`);
        }
      }

      this.logger.info('All migrations completed');
    } catch (error) {
      this.logger.error('Migration failed:', error);
      throw error;
    }
  }

  /**
   * Get executed migrations
   * @private
   */
  async getExecutedMigrations() {
    try {
      const result = await this.query('SELECT version FROM migrations ORDER BY version');
      return result.rows.map((row) => row.version);
    } catch (error) {
      // Migrations table doesn't exist yet
      return [];
    }
  }

  /**
   * Record migration execution
   * @private
   */
  async recordMigration(migration) {
    const sql = 'INSERT INTO migrations (version, name) VALUES (?, ?)';
    await this.query(sql, [migration.version, migration.name]);
  }

  /**
   * Insert record
   * @param {string} table - Table name
   * @param {Object} data - Data to insert
   * @returns {Promise<Object>} Insert result
   */
  async insert(table, data) {
    const columns = Object.keys(data).join(', ');
    const placeholders = Object.keys(data)
      .map(() => '?')
      .join(', ');
    const values = Object.values(data);

    const sql = `INSERT INTO ${table} (${columns}) VALUES (${placeholders})`;
    return await this.query(sql, values);
  }

  /**
   * Update records
   * @param {string} table - Table name
   * @param {Object} data - Data to update
   * @param {Object} where - Where conditions
   * @returns {Promise<Object>} Update result
   */
  async update(table, data, where) {
    const setClause = Object.keys(data)
      .map((key) => `${key} = ?`)
      .join(', ');
    const whereClause = Object.keys(where)
      .map((key) => `${key} = ?`)
      .join(' AND ');

    const sql = `UPDATE ${table} SET ${setClause} WHERE ${whereClause}`;
    const values = [...Object.values(data), ...Object.values(where)];

    return await this.query(sql, values);
  }

  /**
   * Delete records
   * @param {string} table - Table name
   * @param {Object} where - Where conditions
   * @returns {Promise<Object>} Delete result
   */
  async delete(table, where) {
    // Handle empty where clause
    if (!where || Object.keys(where).length === 0) {
      const sql = `DELETE FROM ${table}`;
      return await this.query(sql, []);
    }
    
    const whereClause = Object.keys(where)
      .map((key) => `${key} = ?`)
      .join(' AND ');

    const sql = `DELETE FROM ${table} WHERE ${whereClause}`;
    const values = Object.values(where);

    return await this.query(sql, values);
  }

  /**
   * Select records
   * @param {string} table - Table name
   * @param {Object} options - Select options
   * @returns {Promise<Array>} Selected records
   */
  async select(table, options = {}) {
    let sql = `SELECT ${options.columns || '*'} FROM ${table}`;
    const values = [];

    if (options.where) {
      const whereClause = Object.keys(options.where)
        .map((key) => `${key} = ?`)
        .join(' AND ');
      sql += ` WHERE ${whereClause}`;
      values.push(...Object.values(options.where));
    }

    if (options.orderBy) {
      sql += ` ORDER BY ${options.orderBy}`;
    }

    if (options.limit) {
      sql += ` LIMIT ${options.limit}`;
    }

    if (options.offset) {
      sql += ` OFFSET ${options.offset}`;
    }

    const result = await this.query(sql, values, options);
    return result.rows || [];
  }

  /**
   * Count records
   * @param {string} table - Table name
   * @param {Object} where - Where conditions
   * @returns {Promise<number>} Record count
   */
  async count(table, where = {}) {
    let sql = `SELECT COUNT(*) as count FROM ${table}`;
    const values = [];

    if (Object.keys(where).length > 0) {
      const whereClause = Object.keys(where)
        .map((key) => `${key} = ?`)
        .join(' AND ');
      sql += ` WHERE ${whereClause}`;
      values.push(...Object.values(where));
    }

    const result = await this.query(sql, values);
    return result.rows[0]?.count || 0;
  }

  /**
   * Begin transaction
   * @returns {Promise<void>}
   */
  async beginTransaction() {
    await this.query('BEGIN TRANSACTION');
    this.logger.debug('Transaction started');
  }

  /**
   * Commit transaction
   * @returns {Promise<void>}
   */
  async commitTransaction() {
    await this.query('COMMIT');
    this.logger.debug('Transaction committed');
  }

  /**
   * Rollback transaction
   * @returns {Promise<void>}
   */
  async rollbackTransaction() {
    await this.query('ROLLBACK');
    this.logger.debug('Transaction rolled back');
  }

  /**
   * Execute in transaction
   * @param {Function} callback - Transaction callback
   * @returns {Promise<*>} Transaction result
   */
  async transaction(callback) {
    await this.beginTransaction();

    try {
      const result = await callback(this);
      await this.commitTransaction();
      return result;
    } catch (error) {
      await this.rollbackTransaction();
      throw error;
    }
  }

  /**
   * Clear query cache
   */
  clearCache() {
    this.queryCache.clear();
    this.logger.info('Query cache cleared');
  }

  /**
   * Get database statistics
   * @returns {Object} Database statistics
   */
  async getStatistics() {
    const stats = {
      connected: this.connection?.connected || false,
      type: this.config.type,
      cacheSize: this.queryCache.size,
      tables: Array.from(this.schemas.keys()),
      migrations: this.migrations.length,
    };

    if (this.connection?.connected) {
      // Get table statistics
      stats.tableStats = {};

      for (const tableName of stats.tables) {
        try {
          const count = await this.count(tableName);
          stats.tableStats[tableName] = { rowCount: count };
        } catch (error) {
          stats.tableStats[tableName] = { error: error.message };
        }
      }
    }

    return stats;
  }

  /**
   * Backup database
   * @param {string} backupPath - Backup file path
   * @returns {Promise<void>}
   */
  async backup(backupPath) {
    try {
      this.logger.info(`Creating database backup: ${backupPath}`);

      if (this.config.type === 'sqlite') {
        // For SQLite, copy the database file
        const sourcePath = this.connection.path;
        fs.copyFileSync(sourcePath, backupPath);
      } else {
        // For other databases, export data
        const data = await this.exportData();
        fs.writeFileSync(backupPath, JSON.stringify(data, null, 2));
      }

      this.logger.info('Database backup completed');
    } catch (error) {
      this.logger.error('Database backup failed:', error);
      throw error;
    }
  }

  /**
   * Restore database
   * @param {string} backupPath - Backup file path
   * @returns {Promise<void>}
   */
  async restore(backupPath) {
    try {
      this.logger.info(`Restoring database from: ${backupPath}`);

      if (this.config.type === 'sqlite') {
        // For SQLite, copy the backup file
        const targetPath = this.connection.path;
        fs.copyFileSync(backupPath, targetPath);
      } else {
        // For other databases, import data
        const data = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
        await this.importData(data);
      }

      this.logger.info('Database restore completed');
    } catch (error) {
      this.logger.error('Database restore failed:', error);
      throw error;
    }
  }

  /**
   * Export database data
   * @private
   */
  async exportData() {
    const data = {};

    for (const tableName of this.schemas.keys()) {
      try {
        data[tableName] = await this.select(tableName);
      } catch (error) {
        this.logger.warn(`Failed to export table ${tableName}:`, error.message);
        data[tableName] = [];
      }
    }

    return data;
  }

  /**
   * Import database data
   * @private
   */
  async importData(data) {
    await this.transaction(async (db) => {
      for (const [tableName, records] of Object.entries(data)) {
        if (this.schemas.has(tableName)) {
          // Clear existing data
          await this.query(`DELETE FROM ${tableName}`);

          // Insert new data
          for (const record of records) {
            await this.insert(tableName, record);
          }
        }
      }
    });
  }

  /**
   * Cleanup database utilities
   */
  async cleanup() {
    try {
      await this.disconnect();
      this.clearCache();
      this.schemas.clear();
      this.migrations.length = 0;

      this.logger.info('Database utilities cleaned up');
    } catch (error) {
      this.logger.error('Failed to cleanup database utilities:', error);
    }
  }
}

module.exports = DatabaseUtils;
