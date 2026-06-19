import { useState, useCallback } from 'react';
import { Search, Barcode, Loader2, ImageOff, ExternalLink, Check } from 'lucide-react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

interface ImageResult {
  id: string;
  thumbnail: string;
  title: string;
  source: string;
  url: string;
}

function App() {
  const [productName, setProductName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [images, setImages] = useState<ImageResult[]>([]);
  const [selectedImage, setSelectedImage] = useState<ImageResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const searchImages = useCallback(async () => {
    const query = [productName, barcode].filter(Boolean).join(' ');

    if (!query.trim()) {
      setError('Digite o nome do produto ou código de barras');
      return;
    }

    setLoading(true);
    setError(null);
    setImages([]);
    setSelectedImage(null);
    setSearched(true);

    try {
      const response = await fetch(
        `${SUPABASE_URL}/functions/v1/search-images?q=${encodeURIComponent(query)}`
      );

      if (!response.ok) {
        throw new Error('Falha ao buscar imagens');
      }

      const data = await response.json();

      if (data.images && data.images.length > 0) {
        setImages(data.images);
      } else {
        setError('Nenhuma imagem encontrada');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar imagens');
    } finally {
      setLoading(false);
    }
  }, [productName, barcode]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      searchImages();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="max-w-4xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold text-white mb-3 tracking-tight">
            Buscador de Imagens
          </h1>
          <p className="text-slate-400 text-lg">
            Encontre imagens por nome do produto ou código de barras
          </p>
        </div>

        {/* Search Card */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-slate-700/50 p-6 mb-8 shadow-xl">
          <div className="grid md:grid-cols-2 gap-4 mb-5">
            {/* Product Name Input */}
            <div className="relative">
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Nome do Produto
              </label>
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5" />
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ex: Coca Cola lata 350ml"
                  className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-3.5 pl-12 pr-4 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>
            </div>

            {/* Barcode Input */}
            <div className="relative">
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Código de Barras (opcional)
              </label>
              <div className="relative">
                <Barcode className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5" />
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ex: 7891234567890"
                  className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-3.5 pl-12 pr-4 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                />
              </div>
            </div>
          </div>

          {/* Search Button */}
          <button
            onClick={searchImages}
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-semibold py-3.5 px-6 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/30"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Buscando...
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                Buscar Imagens
              </>
            )}
          </button>

          {/* Error Message */}
          {error && (
            <div className="mt-4 p-4 bg-red-900/30 border border-red-800/50 rounded-xl text-red-400 text-center">
              {error}
            </div>
          )}
        </div>

        {/* Results Grid */}
        {searched && !loading && images.length > 0 && (
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
              <span>Resultados</span>
              <span className="text-sm font-normal text-slate-400">
                ({images.length} imagens encontradas)
              </span>
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {images.map((image) => (
                <button
                  key={image.id}
                  onClick={() => setSelectedImage(image)}
                  className={`group relative aspect-square rounded-xl overflow-hidden border-2 transition-all duration-200 ${
                    selectedImage?.id === image.id
                      ? 'border-emerald-500 ring-2 ring-emerald-500/30 scale-[1.02]'
                      : 'border-slate-700 hover:border-slate-600'
                  }`}
                >
                  <img
                    src={image.thumbnail}
                    alt={image.title}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="%2364748b" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>';
                    }}
                  />

                  {/* Selection Overlay */}
                  <div className={`absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex flex-col justify-end p-3 transition-opacity ${
                    selectedImage?.id === image.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}>
                    <p className="text-white text-xs font-medium truncate">
                      {image.title}
                    </p>
                    <p className="text-slate-400 text-xs truncate mt-0.5">
                      {image.source}
                    </p>
                  </div>

                  {/* Selected Badge */}
                  {selectedImage?.id === image.id && (
                    <div className="absolute top-2 right-2 bg-emerald-500 rounded-full p-1 shadow-lg">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {searched && !loading && images.length === 0 && !error && (
          <div className="text-center py-12">
            <ImageOff className="w-16 h-16 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400">Nenhuma imagem encontrada</p>
          </div>
        )}

        {/* Selected Image Details */}
        {selectedImage && (
          <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-emerald-500/30 p-6 mt-6 shadow-xl">
            <div className="flex flex-col md:flex-row gap-6">
              <div className="md:w-1/3">
                <img
                  src={selectedImage.thumbnail}
                  alt={selectedImage.title}
                  className="w-full aspect-square object-cover rounded-xl"
                />
              </div>
              <div className="md:w-2/3 flex flex-col justify-center">
                <h3 className="text-xl font-semibold text-white mb-2">
                  {selectedImage.title}
                </h3>
                <p className="text-slate-400 mb-3">
                  <span className="text-slate-500">Fonte:</span> {selectedImage.source}
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href={selectedImage.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Ver Original
                  </a>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedImage.url);
                    }}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    Copiar URL
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
