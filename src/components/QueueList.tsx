'use client';

import { useState, useEffect, useMemo } from 'react';
import { ListMusic, Disc, ArrowUpToLine, X, Music, Play } from 'lucide-react';

export interface PlaylistItem {
  id: string;
  videoId: string;
  title: string;
  thumbnail?: string;
  addedBy: string;
  duration?: string;
}

interface QueueListProps {
  queue: PlaylistItem[];
  currentItemId: string | null;
  isPlaying: boolean;
  username: string;
  isHost: boolean;
  onRemoveItem: (id: string) => void;
  onPlayItem: (id: string) => void;
  onMoveNext: (id: string) => void;
}

function QueueThumbnail({
  videoId,
  title,
  rawThumbnail,
}: {
  videoId: string;
  title: string;
  rawThumbnail?: string;
}) {
  const candidates = useMemo(() => [
    rawThumbnail,
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  ].filter((value): value is string => Boolean(value)), [videoId, rawThumbnail]);

  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [videoId, rawThumbnail]);

  const imgSrc = candidates[candidateIndex];

  return (
    <div className="relative w-20 aspect-video shrink-0 overflow-hidden rounded-md bg-[#0B0B0D] border border-line-subtle flex items-center justify-center">
      {imgSrc ? (
        <img
          src={imgSrc}
          alt=""
          width={80}
          height={45}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => {
            setCandidateIndex((current) => current + 1);
          }}
        />
      ) : (
        <div
          role="img"
          aria-label={`Không có ảnh bìa cho ${title}`}
          className="flex h-full w-full items-center justify-center bg-subtle text-ink-muted"
        >
          <Music size={18} />
        </div>
      )}
    </div>
  );
}

export default function QueueList({
  queue,
  currentItemId,
  isPlaying,
  username,
  isHost,
  onRemoveItem,
  onPlayItem,
  onMoveNext,
}: QueueListProps) {
  const currentIndex = currentItemId
    ? queue.findIndex((item) => item.id === currentItemId)
    : -1;

  return (
    <div className="flex flex-col h-full w-full min-h-0">
      <div className="flex items-center gap-2 mb-3 shrink-0 px-1 select-none">
        <ListMusic size={18} className="text-accent shrink-0" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary flex-1">
          Hàng đợi ({queue.length})
        </h3>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {queue.length === 0 ? (
          <div className="flex flex-col items-center justify-center border border-dashed border-line-strong bg-elevated/40 rounded-xl p-8 text-center min-h-[160px] select-none">
            <Disc size={30} className="text-ink-muted mb-3 animate-spin-slow" />
            <p className="text-sm text-ink-secondary">Chưa có bài hát nào trong hàng đợi</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {queue.map((item, index) => {
              const isPlayingNow = item.id === currentItemId;
              const isNextUp = currentIndex >= 0 ? index === currentIndex + 1 : index === 0;

              return (
                <li
                  key={item.id}
                  className={`group relative flex items-center gap-2 rounded-xl border px-3 py-2.5 w-full shrink-0 transition-colors ${
                    isPlayingNow
                      ? 'bg-accent-soft border-accent/40'
                      : 'bg-surface border-line-subtle hover:bg-elevated hover:border-line-strong'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!isHost || isPlayingNow}
                    onClick={() => onPlayItem(item.id)}
                    className={`flex-1 min-w-0 flex items-center gap-3 text-left rounded-lg ${
                      isHost && !isPlayingNow ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <span
                      className={`w-6 shrink-0 text-center text-xs font-mono tabular-nums select-none transition-colors ${
                        isPlayingNow
                          ? 'text-accent font-bold'
                          : 'text-ink-muted font-semibold group-hover:text-ink-primary'
                      }`}
                    >
                      {index + 1}
                    </span>

                    <QueueThumbnail
                      videoId={item.videoId}
                      title={item.title}
                      rawThumbnail={item.thumbnail}
                    />

                    <div className="flex-1 min-w-0 overflow-hidden flex flex-col justify-center gap-1">
                      <span
                        className={`text-sm leading-snug truncate block w-full ${
                          isPlayingNow
                            ? 'font-semibold text-accent'
                            : 'font-semibold text-ink-primary'
                        }`}
                        title={item.title}
                      >
                        {item.title}
                      </span>

                      <div className="text-xs text-ink-secondary flex items-center gap-2 flex-wrap">
                        {isNextUp && (
                          <span className="inline-flex items-center gap-1 bg-elevated border border-line-subtle text-ink-secondary text-xs font-medium px-2 py-0.5 rounded-full select-none">
                            <Play size={11} className="text-accent" />
                            Tiếp theo
                          </span>
                        )}
                        <span className="truncate">
                          Thêm bởi <span className="text-ink-primary font-medium">{item.addedBy}</span>
                        </span>
                        {item.duration && (
                          <span className="text-ink-muted font-mono tabular-nums select-none">
                            • {item.duration}
                          </span>
                        )}
                        {isPlayingNow && (
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                              isPlaying
                                ? 'bg-status-live/10 text-status-live border-status-live/30'
                                : 'bg-status-warn/10 text-status-warn border-status-warn/30'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isPlaying ? 'bg-status-live animate-pulse' : 'bg-status-warn'
                              }`}
                            />
                            {isPlaying ? 'ON AIR' : 'PAUSED'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="shrink-0 flex items-center gap-1 select-none">
                    {isPlayingNow ? (
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-end justify-center gap-1 w-7 h-4 mr-0.5" aria-hidden="true">
                          <div className={`music-bar h-full ${!isPlaying ? 'music-bar-paused' : ''}`} style={{ animationDelay: '0s' }} />
                          <div className={`music-bar h-full ${!isPlaying ? 'music-bar-paused' : ''}`} style={{ animationDelay: '0.3s' }} />
                          <div className={`music-bar h-full ${!isPlaying ? 'music-bar-paused' : ''}`} style={{ animationDelay: '0.6s' }} />
                          <div className={`music-bar h-full ${!isPlaying ? 'music-bar-paused' : ''}`} style={{ animationDelay: '0.2s' }} />
                        </div>
                        {(isHost || item.addedBy === username) && (
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label={`Xóa ${item.title} khỏi hàng đợi`}
                            title="Xóa khỏi hàng đợi"
                            className="h-9 w-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-status-danger hover:bg-status-danger/10 transition-[opacity,color,background-color] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        {isHost && !isNextUp && (
                          <button
                            type="button"
                            onClick={() => onMoveNext(item.id)}
                            aria-label={`Đưa ${item.title} lên phát tiếp`}
                            title="Đưa lên phát tiếp"
                            className="h-9 w-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-accent hover:bg-accent-soft transition-colors cursor-pointer"
                          >
                            <ArrowUpToLine size={16} />
                          </button>
                        )}
                        {(isHost || item.addedBy === username) && (
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label={`Xóa ${item.title} khỏi hàng đợi`}
                            title="Xóa khỏi hàng đợi"
                            className="h-9 w-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-ink-secondary hover:text-status-danger hover:bg-status-danger/10 transition-colors cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
