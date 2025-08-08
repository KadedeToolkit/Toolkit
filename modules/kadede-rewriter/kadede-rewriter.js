// KaDeDe ReWriter Module
// Extracted from KaDeDe_ReWriter Python app

class KaDeDeReWriter {
  constructor() {
    this.isProcessing = false;
    this.currentApiProvider = 'openai';
    this.apiKeys = {};
    this.prompts = {};
    this.processingHistory = [];
    this.maxRetries = 3;

    // Initialize dependencies
    this.initializeDependencies();
  }

  async initialize() {
    return await this.initializeDependencies();
  }

  async initializeDependencies() {
    try {
      // Import required modules
      this.fs = require('fs');
      this.path = require('path');

      // HTTP client for API calls
      this.axios = require('axios');

      console.log('KaDeDe ReWriter module initialized successfully');
    } catch (error) {
      console.error('Failed to initialize KaDeDe ReWriter dependencies:', error);
    }
  }

  // Load configuration from files
  async loadConfiguration() {
    try {
      // Load configuration from main app config
      const appConfigPath = this.path.join(__dirname, '../../config/app-config.json');
      if (this.fs.existsSync(appConfigPath)) {
        const appConfigData = this.fs.readFileSync(appConfigPath, 'utf8');
        const appConfig = JSON.parse(appConfigData);

        // Load API keys from rewriter config
        if (appConfig.rewriter && appConfig.rewriter.providers) {
          this.apiKeys = {
            openai: appConfig.rewriter.providers.openai?.apiKey || '',
            anthropic: appConfig.rewriter.providers.anthropic?.apiKey || '',
            google: appConfig.rewriter.providers.google?.apiKey || '',
          };
          console.log('API keys loaded from app config');
        }

        // Load prompts from rewriter config
        if (appConfig.rewriter && appConfig.rewriter.prompts) {
          this.prompts = appConfig.rewriter.prompts;
          console.log('Prompts loaded from app config');
        }
      }

      return true;
    } catch (error) {
      console.error('Failed to load configuration:', error);
      return false;
    }
  }

  // Set API key for specific provider
  setApiKey(provider, apiKey) {
    this.apiKeys[provider] = apiKey;
    console.log(`API key set for provider: ${provider}`);
  }

  // Get available API providers
  getAvailableProviders() {
    return [
      { id: 'openai', name: 'OpenAI GPT', description: 'GPT-3.5 and GPT-4 models', type: 'premium' },
      { id: 'anthropic', name: 'Anthropic Claude', description: 'Claude AI models', type: 'premium' },
      { id: 'google', name: 'Google Gemini', description: 'Gemini AI models', type: 'premium' },
      { id: 'google-free', name: 'Google Gemini Free', description: 'Gemini AI models with free tier', type: 'free' },
      { id: 'groq', name: 'Groq', description: 'Fast inference with Llama and Mixtral models', type: 'free' },
      { id: 'together', name: 'Together AI', description: 'Open-source models with free credits', type: 'free' },
      { id: 'cohere', name: 'Cohere', description: 'Cohere language models', type: 'premium' },
      { id: 'huggingface', name: 'Hugging Face', description: 'Open source models', type: 'free' },
    ];
  }

  // Set current API provider
  setApiProvider(provider) {
    const availableProviders = this.getAvailableProviders().map((p) => p.id);
    if (availableProviders.includes(provider)) {
      this.currentApiProvider = provider;
      console.log(`API provider set to: ${provider}`);
      return true;
    } else {
      console.error(`Invalid API provider: ${provider}`);
      return false;
    }
  }

  // Get available rewriting modes
  getRewritingModes() {
    return [
      { id: 'academic', name: 'Academic', description: 'Formal academic writing style' },
      { id: 'casual', name: 'Casual', description: 'Informal conversational style' },
      { id: 'professional', name: 'Professional', description: 'Business and professional tone' },
      { id: 'creative', name: 'Creative', description: 'Creative and engaging writing' },
      { id: 'technical', name: 'Technical', description: 'Technical documentation style' },
      { id: 'marketing', name: 'Marketing', description: 'Persuasive marketing copy' },
      { id: 'summary', name: 'Summary', description: 'Concise summary format' },
      { id: 'expand', name: 'Expand', description: 'Detailed expansion of content' },
    ];
  }

  // Rewrite text using AI
  async rewriteText(text, options = {}) {
    const {
      mode = 'professional',
      language = 'english',
      tone = 'neutral',
      length = 'same',
      customPrompt = null,
      onProgress = null,
      apiKey = null,
    } = options;

    this.isProcessing = true;

    try {
      if (onProgress) {
        onProgress({ status: 'preparing', message: 'Preparing rewrite request...' });
      }

      // Validate input
      if (!text || text.trim().length === 0) {
        throw new Error('Input text cannot be empty');
      }

      // Check if API key is provided or exists in stored keys
      const currentApiKey = apiKey || this.apiKeys[this.currentApiProvider];
      if (!currentApiKey) {
        throw new Error(`API key not set for provider: ${this.currentApiProvider}`);
      }

      // Build prompt
      const prompt = this.buildPrompt(text, { mode, language, tone, length, customPrompt });

      if (onProgress) {
        onProgress({ status: 'processing', message: 'Sending request to AI...' });
      }

      // Make API call with provided API key
      const result = await this.callAI(prompt, { onProgress, apiKey: currentApiKey });

      // Process result
      const processedResult = {
        originalText: text,
        rewrittenText: result.text,
        mode: mode,
        language: language,
        tone: tone,
        length: length,
        provider: this.currentApiProvider,
        timestamp: new Date().toISOString(),
        wordCount: {
          original: text.split(' ').length,
          rewritten: result.text.split(' ').length,
        },
        processingTime: result.processingTime,
      };

      // Add to history
      this.processingHistory.push(processedResult);

      if (onProgress) {
        onProgress({ status: 'completed', message: 'Rewriting completed successfully!' });
      }

      return processedResult;
    } catch (error) {
      console.error('Rewriting failed:', error);

      if (onProgress) {
        onProgress({ status: 'error', message: `Error: ${error.message}` });
      }

      throw error;
    } finally {
      this.isProcessing = false;
    }
  }

  // Build prompt based on mode and options
  buildPrompt(text, options) {
    const { mode, language, tone, length, customPrompt } = options;

    if (customPrompt) {
      return `${customPrompt}\n\nText to rewrite:\n${text}`;
    }

    // Use predefined prompts or build dynamic prompt
    let basePrompt = '';

    switch (mode) {
      case 'academic':
        basePrompt =
          'Rewrite the following text in a formal academic style with proper citations format and scholarly language.';
        break;
      case 'casual':
        basePrompt =
          'Rewrite the following text in a casual, conversational style that sounds natural and friendly.';
        break;
      case 'professional':
        basePrompt =
          'Rewrite the following text in a professional business tone that is clear, concise, and appropriate for workplace communication.';
        break;
      case 'creative':
        basePrompt =
          'Rewrite the following text in a creative and engaging style with vivid language and compelling narrative.';
        break;
      case 'technical':
        basePrompt =
          'Rewrite the following text in a technical documentation style with precise terminology and clear instructions.';
        break;
      case 'marketing':
        basePrompt =
          'Rewrite the following text as persuasive marketing copy that engages the audience and drives action.';
        break;
      case 'summary':
        basePrompt =
          'Summarize the following text into a concise overview that captures the main points.';
        break;
      case 'expand':
        basePrompt =
          'Expand the following text with additional details, examples, and explanations while maintaining the original meaning.';
        break;
      default:
        basePrompt = 'Rewrite the following text to improve clarity and readability.';
    }

    // Add language specification
    if (language !== 'english') {
      basePrompt += ` Write the response in ${language}.`;
    }

    // Add tone specification
    if (tone !== 'neutral') {
      basePrompt += ` Use a ${tone} tone.`;
    }

    // Add length specification
    if (length !== 'same') {
      switch (length) {
        case 'shorter':
          basePrompt += ' Make it more concise than the original.';
          break;
        case 'longer':
          basePrompt += ' Make it more detailed than the original.';
          break;
      }
    }

    return `${basePrompt}\n\nText to rewrite:\n${text}`;
  }

  // Call AI API
  async callAI(prompt, options = {}) {
    const { onProgress, apiKey } = options;
    const startTime = Date.now();

    try {
      let response;
      // For google-free provider, always use the provided apiKey from UI
      // For other providers, use provided apiKey or fallback to stored keys
      const currentApiKey = this.currentApiProvider === 'google-free' ? apiKey : (apiKey || this.apiKeys[this.currentApiProvider]);
      
      // Enhanced debug logging
      console.log('🔍 callAI Debug:', {
        currentApiProvider: this.currentApiProvider,
        apiKeyFromOptions: apiKey ? `provided (${apiKey.substring(0, 10)}...)` : 'not provided',
        apiKeyFromStorage: this.apiKeys[this.currentApiProvider] ? 'exists' : 'not exists',
        finalApiKey: currentApiKey ? `resolved (${currentApiKey.substring(0, 10)}...)` : 'not resolved',
        isGoogleFree: this.currentApiProvider === 'google-free'
      });
      
      if (!currentApiKey) {
        throw new Error(`No API key provided for ${this.currentApiProvider}`);
      }

      switch (this.currentApiProvider) {
        case 'openai':
          response = await this.callOpenAI(prompt, onProgress, currentApiKey);
          break;
        case 'anthropic':
          response = await this.callAnthropic(prompt, onProgress, currentApiKey);
          break;
        case 'google':
          response = await this.callGoogle(prompt, onProgress, currentApiKey);
          break;
        case 'google-free':
          response = await this.callGoogleFree(prompt, onProgress, currentApiKey);
          break;
        case 'groq':
          response = await this.callGroq(prompt, onProgress, currentApiKey);
          break;
        case 'together':
          response = await this.callTogether(prompt, onProgress, currentApiKey);
          break;
        case 'huggingface':
          response = await this.callHuggingFace(prompt, onProgress, currentApiKey);
          break;
        default:
          throw new Error(`Unsupported API provider: ${this.currentApiProvider}`);
      }

      const processingTime = Date.now() - startTime;

      return {
        text: response,
        processingTime: processingTime,
      };
    } catch (error) {
      console.error(`API call failed for ${this.currentApiProvider}:`, error);
      throw error;
    }
  }

  // OpenAI API call
  async callOpenAI(prompt, onProgress, apiKey) {
    const response = await this.axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 2000,
        temperature: 0.7,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data.choices[0].message.content;
  }

  // Anthropic API call
  async callAnthropic(prompt, onProgress, apiKey) {
    const response = await this.axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: 'claude-3-sonnet-20240229',
        max_tokens: 2000,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      },
      {
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
        },
      },
    );

    return response.data.content[0].text;
  }

  // Google Gemini API call
  async callGoogle(prompt, onProgress, apiKey) {
    const response = await this.axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${apiKey}`,
      {
        contents: [
          {
            parts: [
              {
                text: prompt,
              },
            ],
          },
        ],
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data.candidates[0].content.parts[0].text;
  }

  // Google Gemini Free API call
  async callGoogleFree(prompt, onProgress, apiKey) {
    // Validate API key before making the request
    if (!apiKey || apiKey.trim() === '') {
      throw new Error('Google Gemini API Error: API Key not found. Please pass a valid API key.');
    }
    
    // Debug logging for API key and URL
    console.log('🔍 callGoogleFree Debug:', {
      apiKeyLength: apiKey.length,
      apiKeyPrefix: apiKey.substring(0, 10) + '...',
      apiKeyValid: apiKey.startsWith('AIza')
    });
    
    const url = `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent`;
    console.log('🔍 Request URL:', url);
    
    try {
      const response = await this.axios.post(
        url,
        {
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
        },
      );

      // Check if response has the expected structure
      if (response.data && response.data.candidates && response.data.candidates[0] && 
          response.data.candidates[0].content && response.data.candidates[0].content.parts && 
          response.data.candidates[0].content.parts[0] && response.data.candidates[0].content.parts[0].text) {
        return response.data.candidates[0].content.parts[0].text;
      } else {
        throw new Error('Invalid response structure from Google Gemini API');
      }
    } catch (error) {
      // Log the detailed error for debugging
      console.error('Google Gemini API Error:', {
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data
      });
      
      // Provide more specific error messages
      if (error.response?.status === 400) {
        const errorData = error.response.data?.error;
        if (errorData) {
          throw new Error(`Google Gemini API Error: ${errorData.message || 'Bad Request - Please check your API key and request format'}`);
        } else {
          throw new Error('Google Gemini API Error: Bad Request - Please check your API key and request format');
        }
      } else if (error.response?.status === 401) {
        throw new Error('Google Gemini API Error: Invalid API key');
      } else if (error.response?.status === 403) {
        throw new Error('Google Gemini API Error: Access forbidden - Check your API key permissions');
      } else if (error.response?.status === 429) {
        throw new Error('Google Gemini API Error: Rate limit exceeded - Please try again later');
      } else {
        throw new Error(`Google Gemini API Error: ${error.message}`);
      }
    }
  }

  // Groq API call
  async callGroq(prompt, onProgress, apiKey) {
    const response = await this.axios.post(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        model: 'llama3-8b-8192',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 2000,
        temperature: 0.7,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data.choices[0].message.content;
  }

  // Together AI API call
  async callTogether(prompt, onProgress, apiKey) {
    const response = await this.axios.post(
      'https://api.together.xyz/v1/chat/completions',
      {
        model: 'meta-llama/Llama-2-7b-chat-hf',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 2000,
        temperature: 0.7,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data.choices[0].message.content;
  }

  // Hugging Face API call
  async callHuggingFace(prompt, onProgress, apiKey) {
    const response = await this.axios.post(
      'https://api-inference.huggingface.co/models/microsoft/DialoGPT-large',
      {
        inputs: prompt,
        parameters: {
          max_length: 2000,
          temperature: 0.7,
          do_sample: true,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    return response.data[0].generated_text || response.data.generated_text;
  }

  // Export processing history to CSV
  exportProcessingHistory(filename = 'rewriting_history.csv') {
    if (this.processingHistory.length === 0) {
      throw new Error('No processing history to export');
    }

    const csvContent = [
      'Timestamp,Mode,Language,Tone,Length,Provider,Original Word Count,Rewritten Word Count,Processing Time (ms)',
      ...this.processingHistory.map(
        (item) =>
          `"${item.timestamp}","${item.mode}","${item.language}","${item.tone}","${item.length}","${item.provider}","${item.wordCount.original}","${item.wordCount.rewritten}","${item.processingTime}"`,
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);

    return filename;
  }

  // Get processing statistics
  getProcessingStats() {
    return {
      isActive: this.isProcessing,
      totalProcessed: this.processingHistory.length,
      currentProvider: this.currentApiProvider,
      availableProviders: this.getAvailableProviders().length,
      historyCount: this.processingHistory.length,
    };
  }

  // Clear processing history
  clearProcessingHistory() {
    this.processingHistory = [];
    console.log('Processing history cleared');
  }

  // Stop current processing
  stopProcessing() {
    this.isProcessing = false;
    console.log('Processing stopped by user');
  }

  // Save configuration
  async saveConfiguration() {
    try {
      // Load current app config
      const appConfigPath = this.path.join(__dirname, '../../config/app-config.json');
      if (this.fs.existsSync(appConfigPath)) {
        const appConfigData = this.fs.readFileSync(appConfigPath, 'utf8');
        const appConfig = JSON.parse(appConfigData);

        // Update rewriter configuration
        if (!appConfig.rewriter) {
          appConfig.rewriter = {};
        }

        // Update prompts
        if (this.prompts) {
          appConfig.rewriter.prompts = this.prompts;
        }

        // Update API keys in providers
        if (this.apiKeys && appConfig.rewriter.providers) {
          if (this.apiKeys.openai && appConfig.rewriter.providers.openai) {
            appConfig.rewriter.providers.openai.apiKey = this.apiKeys.openai;
          }
          if (this.apiKeys.anthropic && appConfig.rewriter.providers.anthropic) {
            appConfig.rewriter.providers.anthropic.apiKey = this.apiKeys.anthropic;
          }
          if (this.apiKeys.google && appConfig.rewriter.providers.google) {
            appConfig.rewriter.providers.google.apiKey = this.apiKeys.google;
          }
        }

        // Save updated config
        this.fs.writeFileSync(appConfigPath, JSON.stringify(appConfig, null, 2));
        console.log('Configuration saved to app config');
        return true;
      }

      console.error('App config file not found');
      return false;
    } catch (error) {
      console.error('Failed to save configuration:', error);
      return false;
    }
  }

  /**
   * Cleanup resources
   */
  async cleanup() {
    try {
      // Reset processing state
      this.isProcessing = false;
      this.processingHistory = [];

      console.log('KaDeDe ReWriter cleaned up successfully');
      return { success: true, message: 'KaDeDe ReWriter cleaned up successfully' };
    } catch (error) {
      console.error('Error during KaDeDe ReWriter cleanup:', error);
      throw error;
    }
  }
}

module.exports = KaDeDeReWriter;
