'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  thumbnail: string;
  channelTitle: string;
  duration?: string;
}

interface SearchUIProps {
  onAddVideo: (video: {
    videoId: string;
    title: string;
    thumbnailUrl: string;
    duration?: string;
  }) => void | Promise<void>;
}

function parseSearchResults(data: unknown): YouTubeSearchResult[] {
  if (
    typeof data !== 'object' ||
    data === null ||
    !('results' in data) ||
    !Array.isArray(data.results)
  ) {
    return [];
  }

  const validResults = data.results.filter(
    (item): item is YouTubeSearchResult =>
      typeof item === 'object' &&
      item !== null &&
      typeof item.videoId === 'string' &&
      typeof item.title === 'string' &&
      typeof item.thumbnail === 'string' &&
      typeof item.channelTitle === 'string' &&
      (item.duration === undefined || typeof item.duration === 'string')
  );

  // Deduplicate by videoId
  return Array.from(
    new Map(validResults.map((result) => [result.videoId, result])).values()
  );
}

function SearchThumbnail({ result }: { result: YouTubeSearchResult }) {
  const fallback = `https://i.ytimg.com/vi/${result.videoId}/hqdefault.jpg`;
  const [src, setSrc] = useState(result.thumbnail || fallback);

  useEffect(() => {
    setSrc(result.thumbnail || fallback);
  }, [result.thumbnail, fallback]);

  return (
    <img
      src={src}
      alt=""
      width={96}
      height={54}
      className="h-full w-full object-cover"
      loading="lazy"
      onError={() => {
        if (src !== fallback) {
          setSrc(fallback);
        }
      }}
    />
  );
}

export default function SearchUI({ onAddVideo }: SearchUIProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<YouTubeSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [addingVideoId, setAddingVideoId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setShowSearchDropdown(false);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);

    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();

    const query = searchQuery.trim();
    if (!query) return;

    abortControllerRef.current?.abort();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setSubmittedQuery(query);
    setSearchError(null);
    setIsSearching(true);
    setShowSearchDropdown(true);

    try {
      const response = await fetch(
        `/api/youtube-search?q=${encodeURIComponent(query)}`,
        {
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error(`Search API returned ${response.status}`);
      }

      const data: unknown = await response.json();

      if (!controller.signal.aborted) {
        setSearchResults(parseSearchResults(data));
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      console.error('YouTube search failed:', error);
      setSearchResults([]);
      setSearchError('Không thể kết nối với dịch vụ tìm kiếm lúc này.');
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  };

  const handleAddVideo = async (result: YouTubeSearchResult) => {
    if (addingVideoId) return;

    setAddingVideoId(result.videoId);
    setAddError(null);

    try {
      await onAddVideo({
        videoId: result.videoId,
        title: result.title,
        thumbnailUrl: result.thumbnail,
        duration: result.duration,
      });
    } catch (error) {
      console.error('Failed to add YouTube video:', error);
      setAddError(error instanceof Error ? error.message : 'Không thể thêm bài hát lúc này.');
    } finally {
      setAddingVideoId(null);
    }
  };

  return (
    <div
      ref={searchRef}
      className="relative mx-auto min-w-[200px] w-full max-w-sm flex-1 z-50"
    >
      <form onSubmit={handleSearch} className="relative w-full">
        <div className="bg-elevated border border-line-subtle focus-within:border-accent rounded-xl h-10 px-3 flex items-center gap-2 transition-colors">
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onFocus={() => {
              if (searchResults.length > 0 || searchError || isSearching) {
                setShowSearchDropdown(true);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setShowSearchDropdown(false);
              }
            }}
            maxLength={100}
            placeholder="Tìm nhạc trên YouTube..."
            aria-label="Tìm nhạc trên YouTube"
            className="flex-1 min-w-0 bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="submit"
            disabled={!searchQuery.trim() || isSearching}
            aria-label="Tìm kiếm"
            className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-subtle disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {isSearching ? (
              <Loader2 size={16} className="animate-spin text-accent" />
            ) : (
              <Search size={16} />
            )}
          </button>
        </div>
      </form>

      {showSearchDropdown && (
        <div className="absolute left-0 right-0 top-full mt-2 w-full max-h-[350px] z-50 bg-surface border border-line-strong rounded-xl shadow-xl overflow-hidden flex flex-col">
          <div className="overflow-y-auto flex-1">
            {isSearching ? (
              <div className="flex flex-col items-center justify-center gap-2 p-8 text-ink-secondary">
                <Loader2 size={22} className="animate-spin text-accent" />
                <span className="text-sm mt-1">Đang tìm kiếm...</span>
              </div>
            ) : searchError ? (
              <div className="p-6 text-center text-sm text-status-danger">
                {searchError}
              </div>
            ) : searchResults.length > 0 ? (
              <div className="flex flex-col">
                {addError && (
                  <div className="p-3 text-center text-sm text-status-danger border-b border-line-subtle bg-status-danger/10">
                    {addError}
                  </div>
                )}
                <ul className="flex flex-col divide-y divide-line-subtle">
                  {searchResults.map((result) => (
                    <li
                      key={result.videoId}
                      className="flex items-center gap-3 p-3 transition-colors hover:bg-elevated"
                    >
                      <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-md bg-[#0B0B0D] border border-line-subtle">
                        <SearchThumbnail result={result} />
                        {result.duration && (
                          <span className="absolute bottom-1 right-1 rounded bg-[#0B0B0D]/85 px-1.5 py-0.5 font-mono text-xs tabular-nums text-[#F5F3EE]">
                            {result.duration}
                          </span>
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-center">
                        <span
                          className="block w-full truncate text-sm font-semibold text-ink-primary"
                          title={result.title}
                        >
                          {result.title}
                        </span>
                        <span
                          className="truncate text-xs text-ink-secondary mt-0.5"
                          title={result.channelTitle}
                        >
                          {result.channelTitle}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={addingVideoId !== null}
                        onClick={() => void handleAddVideo(result)}
                        aria-label={`Thêm ${result.title} vào hàng đợi`}
                        className="h-9 w-9 shrink-0 flex items-center justify-center bg-accent-soft text-accent hover:bg-accent hover:text-accent-fg disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                      >
                        {addingVideoId === result.videoId ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <Plus size={18} />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : submittedQuery ? (
              <div className="p-6 text-center text-sm text-ink-secondary">
                Không tìm thấy kết quả cho “{submittedQuery}”.
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
