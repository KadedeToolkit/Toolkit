import React, { useState, useCallback, useRef } from 'react';
import { Download, FileText, ImageIcon, ChevronsRight, AlertTriangle, X, Archive, Image as ImageIconLucide, Bookmark, UploadCloud, Trash2 } from 'lucide-react';
import { generatePrompts, generateImage, analyzeImageStyle } from './services/gemini';
import { generateImageWithStability } from './services/stability';
import { readTextFromFile, downloadImagesAsZip, fileToBase64 } from './utils/fileHelper';
import { GeneratedImage, AspectRatio, AppState } from './types';
import { Modal } from './components/Modal';

// Custom CSS styles
const customStyles = `
  .custom-scrollbar::-webkit-scrollbar {
    width: 8px;
  }
  .custom-scrollbar::-webkit-scrollbar-track {
    background: rgba(55, 65, 81, 0.3);
    border-radius: 4px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: rgba(139, 92, 246, 0.6);
    border-radius: 4px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: rgba(139, 92, 246, 0.8);
  }
  .animate-fadeIn {
    animation: fadeIn 0.3s ease-out;
  }
  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: scale(0.95);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }
`;

const ASPECT_RATIOS: AspectRatio[] = ["16:9", "9:16", "4:3", "3:4", "1:1"];

type PromptSource = 'script' | 'custom';

export default function App() {
  const [script, setScript] = useState('');
  const [niche, setNiche] = useState('');
  const [imageStyle, setImageStyle] = useState('cinematic, photorealistic, 4k');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [generatedPrompts, setGeneratedPrompts] = useState<string[]>([]);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [progressMessage, setProgressMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [imagePreviewModalOpen, setImagePreviewModalOpen] = useState(false);
  const [currentPreviewImage, setCurrentPreviewImage] = useState<GeneratedImage | null>(null);
  const [promptSource, setPromptSource] = useState<PromptSource>('script');
  const [customPrompts, setCustomPrompts] = useState('');

  const [referenceImageFile, setReferenceImageFile] = useState<File | null>(null);
  const [referenceImagePreviewUrl, setReferenceImagePreviewUrl] = useState<string | null>(null);

  const aiRequestPrompt = useRef('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const referenceImageInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        setScript(await readTextFromFile(file));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to read file.');
        setScript('');
      }
    }
  };

  const handleReferenceImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
        setReferenceImageFile(file);
        setReferenceImagePreviewUrl(URL.createObjectURL(file));
        setError(null);
    } else if (file) {
        setError("Please upload a valid image file (e.g., JPG, PNG, WEBP).");
    }
  };

  const removeReferenceImage = () => {
    setReferenceImageFile(null);
    if(referenceImagePreviewUrl) {
        URL.revokeObjectURL(referenceImagePreviewUrl);
    }
    setReferenceImagePreviewUrl(null);
    if(referenceImageInputRef.current) {
        referenceImageInputRef.current.value = '';
    }
  };


  const handleGenerate = useCallback(async () => {
    setError(null);
    setProgressMessage('Starting generation...');
    setGeneratedImages([]);
    setGeneratedPrompts([]);
    aiRequestPrompt.current = '';

    try {
        let prompts: string[] = [];
        let effectiveImageStyle = imageStyle;

        setAppState(AppState.GENERATING_PROMPTS);

        // 1. Analyze reference image style if it exists to create a combined style guide.
        if (referenceImageFile) {
            setProgressMessage('Analyzing reference image style...');
            try {
                const imageData = await fileToBase64(referenceImageFile);
                const styleFromImage = await analyzeImageStyle(imageData);
                effectiveImageStyle = `${styleFromImage}, ${imageStyle}`;
            } catch (err) {
                const errorMessage = err instanceof Error ? err.message : 'Failed to analyze reference image.';
                setError(errorMessage);
                setAppState(AppState.IDLE);
                return;
            }
        }

        // 2. Get base prompts from script or custom input.
        if (promptSource === 'script') {
            if (!script.trim()) {
                setError('Script cannot be empty.');
                setAppState(AppState.IDLE);
                return;
            }
            setProgressMessage('Analyzing script and generating prompts...');
            // The combined style is passed to the AI to be baked into the generated prompts.
            const { prompts: generated, requestPrompt } = await generatePrompts(script, effectiveImageStyle, niche);
            prompts = generated;
            setGeneratedPrompts(prompts);
            aiRequestPrompt.current = requestPrompt;
        } else { // 'custom'
            if (!customPrompts.trim()) {
                setError('Custom prompts field cannot be empty.');
                setAppState(AppState.IDLE);
                return;
            }
            
            // Parse numbered prompts
            const promptRegex = /^\s*(\d+)\s*[:=\-.]\s*(.+)$/;
            const parsedPrompts: { index: number; text: string }[] = [];

            customPrompts.trim().split('\n').forEach(line => {
                const match = line.trim().match(promptRegex);
                if (match) {
                    parsedPrompts.push({
                        index: parseInt(match[1], 10),
                        text: match[2].trim()
                    });
                }
            });

            if (parsedPrompts.length === 0) {
                setError('No valid numbered prompts found. Use a format like "1. Your prompt".');
                setAppState(AppState.IDLE);
                return;
            }

            // Sort by index and extract prompt text
            prompts = parsedPrompts
                .sort((a, b) => a.index - b.index)
                .map(p => p.text);
            
            setGeneratedPrompts(prompts); // Show original prompts
        }
        
        if (prompts.length === 0) {
            setError("No prompts were generated or provided.");
            setAppState(AppState.IDLE);
            return;
        }
      
        // 3. Generate images from the prompts.
        setAppState(AppState.GENERATING_IMAGES);
        const imageResults: GeneratedImage[] = [];

        for (let i = 0; i < prompts.length; i++) {
            setProgressMessage(`Generating image ${i + 1} of ${prompts.length}...`);

            let finalPrompt = prompts[i];
            // For custom prompts, we append the style here. For script prompts, the style is already baked in.
            if (promptSource === 'custom' && effectiveImageStyle.trim()) {
                finalPrompt = `${prompts[i]}, ${effectiveImageStyle}`;
            }

            // First attempt with Google Gemini
            let result = await generateImage(finalPrompt, aspectRatio);
            let engine: GeneratedImage['engine'] = 'google';

            // Fallback to Stability AI if Google blocks the prompt for safety reasons
            if (result.error && result.error.includes('safety reasons') && process.env.STABILITY_API_KEY) {
                setProgressMessage(`Prompt ${i + 1} rejected by Google. Retrying with Stability AI...`);
                engine = 'stability'; // We are now attempting with stability
                result = await generateImageWithStability(finalPrompt, aspectRatio);
                
                // If fallback also failed, we enrich the error message.
                if (result.error) {
                    result.error = `Google blocked prompt. Stability AI also failed: ${result.error}`;
                }
            }


            let newImage: GeneratedImage;
            if (result.base64) {
                 newImage = {
                    prompt: prompts[i], // Show the original prompt
                    base64: result.base64,
                    url: `data:image/jpeg;base64,${result.base64}`,
                    engine,
                };
            } else {
                 newImage = {
                    prompt: prompts[i],
                    error: result.error || 'Failed to generate image.',
                    engine,
                };
            }
            
            imageResults.push(newImage);
            setGeneratedImages([...imageResults]); // Update state after each attempt
        }
      
        setAppState(AppState.DONE);
        const successfulImages = imageResults.filter(img => !img.error).length;
        if (successfulImages === prompts.length) {
            setProgressMessage('All images generated successfully!');
        } else {
            setProgressMessage(`Generated ${successfulImages} of ${prompts.length} images. Some prompts may have failed.`);
        }

    } catch (err) {
        console.error(err);
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(errorMessage);
        setAppState(AppState.IDLE);
    }
  }, [script, imageStyle, niche, aspectRatio, promptSource, customPrompts, referenceImageFile]);

  const downloadPrompts = () => {
    const blob = new Blob([generatedPrompts.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'generated_prompts.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const openImagePreview = (image: GeneratedImage) => {
    setCurrentPreviewImage(image);
    setImagePreviewModalOpen(true);
  };
  
  const isLoading = appState === AppState.GENERATING_PROMPTS || appState === AppState.GENERATING_IMAGES;
  const isScriptMode = promptSource === 'script';

  // Theme change listener
  React.useEffect(() => {
    const handleThemeChange = (event: CustomEvent) => {
      // Force re-render when theme changes
      setScript(prev => prev); // Trigger re-render
    };

    window.addEventListener('themeChanged', handleThemeChange as EventListener);
    
    return () => {
      window.removeEventListener('themeChanged', handleThemeChange as EventListener);
    };
  }, []);

  // Get current theme from document body classes
  const getCurrentTheme = () => {
    if (document.body.classList.contains('theme-light')) return 'light';
    if (document.body.classList.contains('theme-dark')) return 'dark';
    return 'dark'; // default
  };

  const currentTheme = getCurrentTheme();
  const isDarkTheme = currentTheme === 'dark';

  // Dynamic theme classes
  const themeClasses = {
    background: isDarkTheme 
      ? 'min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-gray-200' 
      : 'min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-50 text-gray-800',
    cardBg: isDarkTheme 
      ? 'bg-gradient-to-br from-gray-800/80 via-gray-800/60 to-gray-900/80' 
      : 'bg-gradient-to-br from-white/90 via-gray-50/80 to-white/90',
    inputBg: isDarkTheme 
      ? 'bg-gradient-to-br from-gray-900 to-gray-800 border-gray-600 text-gray-200 placeholder-gray-500' 
      : 'bg-gradient-to-br from-white to-gray-50 border-gray-300 text-gray-800 placeholder-gray-400',
    textPrimary: isDarkTheme ? 'text-gray-200' : 'text-gray-800',
    textSecondary: isDarkTheme ? 'text-gray-400' : 'text-gray-600',
    borderColor: isDarkTheme ? 'border-gray-600/50' : 'border-gray-300/50'
  };

  return (
    <div className={`${themeClasses.background} font-sans p-4 sm:p-6 lg:p-8 relative overflow-hidden`}>
      <style>{customStyles}</style>
      {/* Background decorative elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl animate-pulse" style={{animationDelay: '2s'}}></div>
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl animate-pulse" style={{animationDelay: '4s'}}></div>
      </div>
      
      <div className="max-w-7xl mx-auto relative z-10">
        <header className="text-center mb-12">
          <div className="inline-block p-1 bg-gradient-to-r from-primary-500 to-purple-600 rounded-2xl mb-6">
            <div className="bg-gray-900 rounded-xl px-8 py-4">
              <h1 className="text-4xl sm:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-primary-400 via-purple-400 to-pink-400 animate-pulse">
                KaDeDe AI Studio
              </h1>
            </div>
          </div>
          <p className="mt-4 text-xl text-gray-300 font-medium">Transform your scripts into stunning visuals with AI magic ✨</p>
          <div className="mt-4 flex justify-center space-x-4 text-sm text-gray-400">
            <span className="flex items-center gap-1"><span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span> Powered by Gemini AI</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 bg-purple-400 rounded-full animate-pulse"></span> Stability AI Backup</span>
          </div>
        </header>

        <main className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column: Inputs & Controls */}
          <div className={`flex flex-col gap-6 p-8 ${themeClasses.cardBg} backdrop-blur-sm rounded-3xl border ${themeClasses.borderColor} shadow-2xl hover:shadow-primary-500/10 transition-all duration-300 hover:border-primary-500/30`}>
            
            <section className="group">
              <div className="flex items-center mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-gradient-to-r from-primary-500 to-purple-500 rounded-full mr-3 group-hover:scale-110 transition-transform duration-300">
                  <span className="text-white font-bold text-sm">1</span>
                </div>
                <label className={`flex items-center text-xl font-bold ${themeClasses.textPrimary} group-hover:text-primary-300 transition-colors`}>
                  <FileText className="w-6 h-6 mr-2 text-primary-400 group-hover:text-primary-300" />
                  Provide Content
                </label>
              </div>
              <div className="flex bg-gradient-to-r from-gray-900 to-gray-800 border border-gray-600 rounded-xl p-1.5 mb-4 shadow-inner">
                <button onClick={() => setPromptSource('script')} disabled={isLoading} className={`flex-1 p-3 text-sm font-bold rounded-lg transition-all duration-300 ${!isScriptMode ? 'text-gray-400 hover:bg-gray-700/50 hover:text-gray-200' : 'bg-gradient-to-r from-primary-600 to-primary-500 text-white shadow-lg transform scale-105'}`}>📝 From Script</button>
                <button onClick={() => setPromptSource('custom')} disabled={isLoading} className={`flex-1 p-3 text-sm font-bold rounded-lg transition-all duration-300 ${isScriptMode ? 'text-gray-400 hover:bg-gray-700/50 hover:text-gray-200' : 'bg-gradient-to-r from-primary-600 to-primary-500 text-white shadow-lg transform scale-105'}`}>✨ From Prompts</button>
              </div>

              {isScriptMode ? (
                <div className="flex flex-col gap-4">
                  <div className="relative group">
                    <textarea
                      id="script-input"
                      value={script}
                      onChange={(e) => setScript(e.target.value)}
                      placeholder="✍️ Paste your script here, or upload a file. The AI will create a prompt for each paragraph or logical scene."
                      className={`w-full h-44 p-4 ${themeClasses.inputBg} rounded-xl focus:ring-2 focus:ring-primary-400 focus:border-primary-400 transition-all duration-300 resize-none shadow-inner group-hover:shadow-lg`}
                      disabled={isLoading}
                    />
                    <div className="absolute top-3 right-3 text-xs text-gray-500 bg-gray-800/80 px-2 py-1 rounded-full">
                      {script.length} chars
                    </div>
                  </div>
                  <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".txt,.docx" className="hidden" />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full text-center px-6 py-3 bg-gradient-to-r from-gray-700 to-gray-600 hover:from-gray-600 hover:to-gray-500 text-gray-200 font-bold rounded-xl transition-all duration-300 disabled:opacity-50 shadow-lg hover:shadow-xl transform hover:scale-[1.02] active:scale-[0.98] border border-gray-500/30"
                    disabled={isLoading}
                  >
                    📁 Upload Script File (.txt, .docx)
                  </button>
                   <div className="bg-gradient-to-r from-gray-800/50 to-gray-700/50 p-4 rounded-xl border border-gray-600/50">
                      <label htmlFor="niche-input" className={`flex items-center text-sm font-bold mb-3 ${themeClasses.textPrimary}`}>
                        <Bookmark className="w-5 h-5 mr-2 text-purple-400" />
                        🎯 Niche / Topic (Optional)
                      </label>
                      <input
                        id="niche-input"
                        type="text"
                        value={niche}
                        onChange={(e) => setNiche(e.target.value)}
                        placeholder="e.g., futuristic gadgets, ancient history, cyberpunk aesthetics"
                        className={`w-full p-3 ${themeClasses.inputBg} rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-purple-400 transition-all duration-300 shadow-inner`}
                        disabled={isLoading || !isScriptMode}
                      />
                       <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">💡 Provide a topic to give the AI more context about the script.</p>
                    </div>
                </div>
              ) : (
                <div className="relative group">
                  <textarea
                    id="custom-prompts-input"
                    value={customPrompts}
                    onChange={(e) => setCustomPrompts(e.target.value)}
                    placeholder="✨ Use numbers to order your prompts:\n1. A futuristic city at sunset\n2. A robot in a cyberpunk alley\n3. An ancient temple with mystical lights"
                    className={`w-full h-64 p-4 ${themeClasses.inputBg} rounded-xl focus:ring-2 focus:ring-primary-400 focus:border-primary-400 transition-all duration-300 resize-none shadow-inner group-hover:shadow-lg`}
                    disabled={isLoading}
                  />
                  <div className="absolute top-3 right-3 text-xs text-gray-500 bg-gray-800/80 px-2 py-1 rounded-full">
                    {customPrompts.split('\n').filter(line => line.trim()).length} prompts
                  </div>
                </div>
              )}
            </section>
            
            <section className="group">
              <div className="flex items-center mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full mr-3 group-hover:scale-110 transition-transform duration-300">
                  <span className="text-white font-bold text-sm">2</span>
                </div>
                <h3 className={`flex items-center text-xl font-bold ${themeClasses.textPrimary} group-hover:text-purple-300 transition-colors`}>
                    <ImageIcon className="w-6 h-6 mr-2 text-purple-400 group-hover:text-purple-300" />
                    Define Image Style
                </h3>
              </div>
              <div className="flex flex-col gap-6 p-6 bg-gradient-to-br from-gray-900/70 via-gray-800/50 to-gray-900/70 border border-gray-600/50 rounded-2xl shadow-inner backdrop-blur-sm">
                  <div>
                       <label className="text-sm font-bold text-gray-200 mb-2 block flex items-center gap-2">
                         🖼️ Reference Image (Optional)
                       </label>
                       <p className="text-xs text-gray-400 mb-3 flex items-center gap-1">🎨 Upload an image to automatically analyze and apply its style.</p>
                       <input type="file" ref={referenceImageInputRef} onChange={handleReferenceImageChange} accept="image/*" className="hidden" />
                       {referenceImagePreviewUrl ? (
                           <div className="relative group w-full p-3 border-2 border-dashed border-purple-500/50 bg-gradient-to-r from-purple-900/20 to-pink-900/20 rounded-xl flex items-center gap-4 hover:border-purple-400 transition-all duration-300">
                               <img src={referenceImagePreviewUrl} alt="Reference Preview" className="w-20 h-20 object-cover rounded-lg shadow-lg border-2 border-purple-400/30" />
                               <div className="flex-1 text-sm">
                                   <p className="font-bold text-gray-200 truncate mb-1">{referenceImageFile?.name}</p>
                                   <p className="text-purple-300 text-xs">{(referenceImageFile!.size / 1024).toFixed(1)} KB • Ready for analysis</p>
                               </div>
                               <button onClick={removeReferenceImage} disabled={isLoading} className="absolute top-2 right-2 p-2 bg-red-500/20 hover:bg-red-500/40 rounded-full text-red-400 hover:text-red-300 transition-all duration-300 border border-red-500/30">
                                   <Trash2 className="w-4 h-4" />
                               </button>
                           </div>
                       ) : (
                           <button onClick={() => referenceImageInputRef.current?.click()} disabled={isLoading} className="w-full p-6 border-2 border-dashed border-gray-600 hover:border-purple-500 bg-gradient-to-br from-gray-800/50 to-gray-700/50 hover:from-purple-900/20 hover:to-pink-900/20 rounded-xl flex flex-col items-center justify-center text-gray-400 hover:text-purple-400 transition-all duration-300 disabled:opacity-50 group">
                               <UploadCloud className="w-10 h-10 mb-3 group-hover:scale-110 transition-transform duration-300" />
                               <span className="text-sm font-bold">📸 Upload Reference Image</span>
                               <span className="text-xs text-gray-500 mt-1">PNG, JPG, WEBP supported</span>
                           </button>
                       )}
                   </div>
                  
                  <div className="relative">
                     <div className="absolute inset-0 flex items-center">
                       <div className="w-full border-t border-gradient-to-r from-transparent via-gray-600 to-transparent"></div>
                     </div>
                     <div className="relative flex justify-center">
                       <span className="bg-gray-800 px-3 text-xs text-gray-400">✨</span>
                     </div>
                   </div>

                   <div>
                       <label htmlFor="style-input" className={`text-sm font-bold ${themeClasses.textPrimary} mb-2 block flex items-center gap-2`}>
                         🎨 Style Keywords
                       </label>
                       <p className={`text-xs ${themeClasses.textSecondary} mb-3 flex items-center gap-1`}>🔮 Add keywords to enhance and combine with the reference style.</p>
                       <input
                           id="style-input"
                           type="text"
                           value={imageStyle}
                           onChange={(e) => setImageStyle(e.target.value)}
                           placeholder="e.g., highly detailed, cinematic, 4k, vibrant colors, dramatic lighting"
                           className={`w-full p-3 ${themeClasses.inputBg} rounded-lg focus:ring-2 focus:ring-pink-400 focus:border-pink-400 transition-all duration-300 shadow-inner`}
                           disabled={isLoading}
                       />
                   </div>
              </div>
            </section>

            <section className="group">
              <div className="flex items-center mb-4">
                <div className="flex items-center justify-center w-8 h-8 bg-gradient-to-r from-pink-500 to-orange-500 rounded-full mr-3 group-hover:scale-110 transition-transform duration-300">
                  <span className="text-white font-bold text-sm">3</span>
                </div>
                <h3 className={`flex items-center text-xl font-bold ${themeClasses.textPrimary} group-hover:text-pink-300 transition-colors`}>
                  <ImageIconLucide className="w-6 h-6 mr-2 text-pink-400 group-hover:text-pink-300" />
                  Aspect Ratio
                </h3>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 p-4 bg-gradient-to-br from-gray-900/50 to-gray-800/50 rounded-2xl border border-gray-600/50">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    onClick={() => setAspectRatio(ratio)}
                    className={`p-3 text-center rounded-xl font-bold transition-all duration-300 transform hover:scale-105 active:scale-95 ${
                      aspectRatio === ratio
                        ? 'bg-gradient-to-r from-pink-600 to-orange-500 text-white ring-2 ring-pink-400 shadow-lg shadow-pink-500/25'
                        : `${themeClasses.cardBg} ${themeClasses.borderColor} ${themeClasses.textSecondary} hover:text-white border`
                    }`}
                    disabled={isLoading}
                  >
                    📐 {ratio}
                  </button>
                ))}
              </div>
            </section>
            
            <div className="mt-6">
              <button
                  onClick={handleGenerate}
                  disabled={isLoading || (promptSource === 'script' && !script.trim()) || (promptSource === 'custom' && !customPrompts.trim())}
                  className={`w-full flex items-center justify-center gap-3 py-4 px-8 text-xl font-bold text-white bg-gradient-to-r from-primary-600 via-purple-600 to-pink-600 rounded-2xl hover:from-primary-500 hover:via-purple-500 hover:to-pink-500 transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98] disabled:from-gray-600 disabled:via-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed disabled:scale-100 shadow-2xl hover:shadow-primary-500/25 border border-primary-400/30 relative overflow-hidden group`}
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                  {isLoading ? (
                    <>
                      <div className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span className="relative z-10">🎨 Processing Magic...</span>
                    </>
                  ) : (
                    <>
                      <span className="relative z-10">🚀 Generate Images</span>
                      <ChevronsRight className="w-7 h-7 relative z-10 group-hover:translate-x-1 transition-transform duration-300" />
                    </>
                  )}
              </button>
              {error && (
                <div className={`mt-4 p-4 bg-gradient-to-r from-red-900/50 to-red-800/50 border border-red-600/50 text-red-200 rounded-xl backdrop-blur-sm`}>
                  <div className="flex items-center gap-2">
                    <span className="text-red-400">⚠️</span>
                    <span className="font-semibold">Error:</span>
                  </div>
                  <p className="mt-1 text-sm">{error}</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Outputs */}
          <div className="flex flex-col gap-6 p-8 bg-gradient-to-br from-gray-800/80 via-gray-800/60 to-gray-900/80 backdrop-blur-sm rounded-3xl border border-gray-600/50 shadow-2xl hover:shadow-purple-500/10 transition-all duration-300 hover:border-purple-500/30 min-h-[600px]">
            {appState === AppState.IDLE && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="relative mb-6">
                  <div className="absolute inset-0 bg-gradient-to-r from-purple-500/20 to-pink-500/20 rounded-full blur-xl animate-pulse"></div>
                  <div className={`relative ${themeClasses.cardBg} p-6 rounded-2xl border ${themeClasses.borderColor}`}>
                    <ImageIcon className="w-20 h-20 text-purple-400 mx-auto" />
                  </div>
                </div>
                <h3 className="text-2xl font-bold mb-3 bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">🎨 Ready to Create Magic</h3>
                <p className={`${themeClasses.textSecondary} text-lg max-w-md leading-relaxed`}>Configure your creative settings and unleash the power of AI to generate stunning, unique images ✨</p>
                <div className={`mt-6 flex items-center gap-2 text-sm ${themeClasses.textSecondary}`}>
                  <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
                  <span>AI Engine Ready</span>
                </div>
              </div>
            )}
            
            {(isLoading || appState === AppState.DONE) && (
              <>
                {isScriptMode && aiRequestPrompt.current && (
                    <section className={`${themeClasses.cardBg} rounded-2xl p-6 border border-blue-500/30 backdrop-blur-sm flex-shrink-0`}>
                        <div className="flex items-center justify-between mb-4">
                            <h3 className={`text-xl font-bold ${themeClasses.textPrimary} flex items-center gap-3`}>
                                <div className="p-2 bg-blue-500/20 rounded-lg">
                                    <FileText className="w-6 h-6 text-blue-400" />
                                </div>
                                🤖 AI Request for Prompts
                            </h3>
                        </div>
                        <div className={`max-h-40 p-4 ${themeClasses.inputBg} border border-blue-400/30 rounded-xl overflow-y-auto backdrop-blur-sm`}>
                            <pre className={`text-sm ${themeClasses.textPrimary} whitespace-pre-wrap font-mono`}>
                                {aiRequestPrompt.current}
                            </pre>
                        </div>
                    </section>
                )}

                 {(generatedPrompts.length > 0 || isLoading) && (
                    <section className={`${themeClasses.cardBg} rounded-2xl p-6 border border-green-500/30 backdrop-blur-sm flex-shrink-0`}>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className={`text-xl font-bold ${themeClasses.textPrimary} flex items-center gap-3`}>
                            <div className="p-2 bg-green-500/20 rounded-lg">
                                <FileText className="w-6 h-6 text-green-400" />
                            </div>
                            ✨ Generated Prompts ({generatedPrompts.length})
                        </h3>
                        <button
                            onClick={downloadPrompts}
                            disabled={generatedPrompts.length === 0}
                            className="px-4 py-2 text-sm bg-gradient-to-r from-green-600 to-emerald-700 hover:from-green-500 hover:to-emerald-600 text-white rounded-xl transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-green-500/25 border border-green-400/30 disabled:opacity-50 flex items-center gap-2"
                        >
                            <Download className="w-4 h-4" /> 📥 Download
                        </button>
                      </div>
                      <div className={`h-40 p-4 ${themeClasses.inputBg} border border-green-400/30 rounded-xl overflow-y-auto backdrop-blur-sm`}>
                        {appState === AppState.GENERATING_PROMPTS && <p className="text-green-300 font-medium">🔄 Generating prompts...</p>}
                        <div className="space-y-3">
                            {generatedPrompts.map((p, i) => (
                                <div key={i} className={`text-sm ${themeClasses.textPrimary} ${themeClasses.inputBg} p-3 rounded-lg border-l-4 border-green-400 hover:opacity-80 transition-all duration-300`}>
                                    {p}
                                </div>
                            ))}
                        </div>
                      </div>
                    </section>
                )}
                
                <div className="flex-grow flex flex-col">
                   <div className="flex justify-between items-center mb-6">
                        <h2 className={`text-2xl font-bold ${themeClasses.textPrimary} flex items-center gap-3`}>
                          <div className="p-2 bg-purple-500/20 rounded-lg">
                            <ImageIcon className="w-7 h-7 text-purple-400" />
                          </div>
                          🎨 Generated Images ({generatedImages.length})
                        </h2>
                        <button
                          onClick={() => downloadImagesAsZip(generatedImages)}
                          disabled={!generatedImages.some(img => !img.error) || isLoading}
                          className="flex items-center gap-2 px-4 py-2 text-sm font-bold bg-gradient-to-r from-green-600 to-emerald-700 hover:from-green-500 hover:to-emerald-600 text-white rounded-xl transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-green-500/25 border border-green-400/30 disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100"
                        >
                            <Archive className="w-4 h-4" /> 📦 Download All (.zip)
                        </button>
                   </div>
                   
                   {progressMessage && appState !== AppState.DONE && <div className="text-center py-3 text-primary-300 font-semibold text-lg">{progressMessage}</div>}
                   {progressMessage && appState === AppState.DONE && <div className="text-center py-3 text-green-400 font-semibold text-lg">{progressMessage}</div>}


                    <div className={`flex-grow ${themeClasses.cardBg} ${themeClasses.borderColor} rounded-2xl p-6 overflow-y-auto backdrop-blur-sm`}>
                        {generatedImages.length > 0 ? (
                           <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                                {appState === AppState.GENERATING_IMAGES && (
                                  <div className="aspect-square bg-gradient-to-br from-purple-900/30 to-pink-900/30 rounded-2xl border border-purple-500/30 flex items-center justify-center backdrop-blur-sm">
                                    <div className="text-center">
                                      <div className="w-12 h-12 border-4 border-purple-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                                      <p className="text-lg font-semibold text-purple-300">🎭 Creating Magic...</p>
                                      <p className={`text-sm ${themeClasses.textSecondary} mt-1`}>AI is painting your vision</p>
                                    </div>
                                  </div>
                                )}
                                {generatedImages.map((image, index) => (
                                    <div key={index} className={`group relative aspect-square ${themeClasses.cardBg} rounded-2xl ${themeClasses.borderColor} overflow-hidden backdrop-blur-sm hover:border-purple-400/50 transition-all duration-300 hover:shadow-2xl hover:shadow-purple-500/20`}>
                                        {image.url ? (
                                            <>
                                                <img src={image.url} alt={image.prompt} className="w-full h-full object-cover cursor-pointer hover:scale-110 transition-all duration-500 filter hover:brightness-110" onClick={() => openImagePreview(image)}/>
                                                {image.engine && (
                                                    <span className={`absolute top-3 left-3 px-3 py-1 text-xs font-bold text-white rounded-full capitalize shadow-lg ${image.engine === 'google' ? 'bg-gradient-to-r from-blue-600 to-blue-500' : 'bg-gradient-to-r from-purple-600 to-purple-500'}`}>
                                                        ✨ {image.engine}
                                                    </span>
                                                )}
                                                <div className="absolute inset-0 bg-black/0 hover:bg-black/40 transition-all duration-300 opacity-0 group-hover:opacity-100 flex items-end justify-end p-4">
                                                     <a
                                                        href={image.url}
                                                        download={`image_${image.engine || 'unknown'}_${index + 1}.jpeg`}
                                                        className="p-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl transition-all duration-300 transform hover:scale-110 shadow-lg hover:shadow-purple-500/25 border border-purple-400/30"
                                                        title="Download Image"
                                                    >
                                                        <Download className="w-5 h-5"/>
                                                    </a>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-red-900/30 to-red-800/20 border border-red-600/50 rounded-2xl backdrop-blur-sm">
                                                <div className="p-3 bg-red-500/20 rounded-full mb-3">
                                                  <AlertTriangle className="w-10 h-10 text-red-400"/>
                                                </div>
                                                <p className="text-sm font-bold text-red-300 mb-1">⚠️ Generation Failed</p>
                                                {image.engine && <p className="text-xs text-gray-400 capitalize mb-2">via {image.engine}</p>}
                                                <p className="text-xs text-gray-400 mb-2">{image.error}</p>
                                                <p className="text-xs text-gray-500 line-clamp-2">Prompt: {image.prompt}</p>
                                            </div>
                                        )}
                                    </div>
                                ))}
                           </div>
                        ) : (
                            <div className="flex items-center justify-center h-full text-center">
                                <div className="text-gray-400">
                                  <div className="mb-4">
                                    <ImageIcon className="w-16 h-16 mx-auto text-gray-600" />
                                  </div>
                                  <p className="text-lg font-semibold">{isLoading ? '🎨 Starting image generation...' : '🖼️ Images will appear here'}</p>
                                  <p className="text-sm text-gray-500 mt-2">{isLoading ? 'Please wait while AI creates your visuals' : 'Configure settings and generate to see results'}</p>
                                </div>
                            </div>
                        )}
                   </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {imagePreviewModalOpen && currentPreviewImage && (
         <Modal title="🖼️ Image Preview" onClose={() => setImagePreviewModalOpen(false)} maxWidth="max-w-6xl">
            <div className="flex flex-col lg:flex-row gap-8">
              <div className="flex-shrink-0 lg:w-2/3">
                <div className="relative group">
                  <img 
                    src={currentPreviewImage.url!} 
                    alt={currentPreviewImage.prompt} 
                    className={`w-full h-auto object-contain rounded-2xl max-h-[75vh] shadow-2xl border ${themeClasses.borderColor}`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                  {currentPreviewImage.engine && (
                    <span className={`absolute top-4 left-4 px-4 py-2 text-sm font-bold text-white rounded-xl capitalize shadow-lg backdrop-blur-sm ${currentPreviewImage.engine === 'google' ? 'bg-gradient-to-r from-blue-600/90 to-blue-500/90' : 'bg-gradient-to-r from-purple-600/90 to-purple-500/90'}`}>
                      ✨ {currentPreviewImage.engine} AI
                    </span>
                  )}
                </div>
              </div>
              <div className="flex-1 space-y-6">
                <div className={`${themeClasses.cardBg} p-6 rounded-2xl border border-blue-500/30 backdrop-blur-sm`}>
                  <h3 className={`text-xl font-bold ${themeClasses.textPrimary} mb-4 flex items-center gap-3`}>
                    <div className="p-2 bg-blue-500/20 rounded-lg">
                      <FileText className="w-6 h-6 text-blue-400" />
                    </div>
                    ✨ Generated Prompt
                  </h3>
                  <div className={`${themeClasses.inputBg} p-4 rounded-xl border-l-4 border-blue-400`}>
                    <p className={`${themeClasses.textPrimary} leading-relaxed`}>{currentPreviewImage.prompt}</p>
                  </div>
                </div>
                
                <div className={`${themeClasses.cardBg} p-6 rounded-2xl border border-green-500/30 backdrop-blur-sm`}>
                  <h4 className={`text-lg font-bold ${themeClasses.textPrimary} mb-4 flex items-center gap-2`}>
                    <span className="text-green-400">📊</span>
                    Image Details
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div className={`${themeClasses.inputBg} p-3 rounded-lg`}>
                      <span className={themeClasses.textSecondary}>Engine:</span>
                      <p className={`${themeClasses.textPrimary} font-semibold capitalize`}>{currentPreviewImage.engine || 'Unknown'} AI</p>
                    </div>
                    <div className={`${themeClasses.inputBg} p-3 rounded-lg`}>
                      <span className={themeClasses.textSecondary}>Aspect Ratio:</span>
                      <p className={`${themeClasses.textPrimary} font-semibold`}>{aspectRatio}</p>
                    </div>
                  </div>
                </div>

                <a
                  href={currentPreviewImage.url!}
                  download={`kadede_ai_${currentPreviewImage.engine || 'unknown'}_${generatedImages.filter(i => !i.error).findIndex(img => img.url === currentPreviewImage.url) + 1}.jpeg`}
                  className="w-full flex items-center justify-center gap-3 py-4 px-6 text-lg font-bold text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 rounded-2xl transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-purple-500/25 border border-purple-400/30"
                >
                  <Download className="w-6 h-6"/> 📥 Download High Quality Image
                </a>
              </div>
            </div>
         </Modal>
      )}

    </div>
  );
}