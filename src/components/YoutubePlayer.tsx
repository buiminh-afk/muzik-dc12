'use client';

import { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Music, Volume2, VolumeX, Volume1, Hourglass, AlertCircle, ExternalLink } from 'lucide-react';

interface YoutubePlayerProps {
  roomId: string;
  itemId?: string | null;
  videoId: string | null;
  isPlaying: boolean;
  seekTime: number | null;
  reloadToken?: number;
  isHost: boolean;
  onSeek: (time: number) => void;
  onTogglePlayback: () => void;
  duration?: string;
  reactions: { id: string; emoji: string; x: number }[];
  viewMode?: 'audio' | 'video';
  isWaitingForOthers?: boolean;
  waitingCount?: number;
  onPlayerStateChange: (state: 'PLAYING' | 'PAUSED', time: number) => void;
  onVideoEnded: () => void;
  onVideoTitleLoaded: (videoId: string, title: string) => void;
  onTimeUpdate?: (time: number) => void;
}

interface PlayerFailure {
  title: string;
  message: string;
  retryable: boolean;
  errorCode?: number;
  openOnYouTube?: boolean;
}

function getYoutubePlayerFailure(errorCode: number | null): PlayerFailure {
  switch (errorCode) {
    case 2:
      return {
        title: 'Video không hợp lệ',
        message: 'Mã video không hợp lệ. Hãy chọn một video khác.',
        retryable: false,
        errorCode,
      };
    case 5:
      return {
        title: 'YouTube không phát được video',
        message: 'Trình phát gặp lỗi khi mở video. Bạn có thể thử lại.',
        retryable: true,
        errorCode,
      };
    case 100:
      return {
        title: 'Video không còn khả dụng',
        message: 'Video có thể đã bị xóa, đặt riêng tư hoặc không tồn tại.',
        retryable: false,
        errorCode,
      };
    case 101:
    case 150:
      return {
        title: 'Video không cho phép phát nhúng',
        message: 'Chủ video không cho phép phát trong Muzik. Hãy mở video trên YouTube hoặc chọn bài khác.',
        retryable: false,
        errorCode,
        openOnYouTube: true,
      };
    case 153:
      return {
        title: 'YouTube chưa xác minh được trình phát',
        message: 'Tải lại phòng. Nếu lỗi vẫn còn, hãy thử chọn video khác.',
        retryable: true,
        errorCode,
      };
    default:
      return {
        title: 'YouTube không phát được video',
        message: errorCode === null
          ? 'YouTube gặp lỗi khi phát video. Hãy thử lại hoặc chọn bài khác.'
          : `YouTube trả về mã lỗi ${errorCode}. Hãy thử lại hoặc chọn bài khác.`,
        retryable: true,
        ...(errorCode !== null ? { errorCode } : {}),
      };
  }
}

// Format seconds to mm:ss
function formatTime(seconds: number): string {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

let youtubeApiPromise: Promise<any> | null = null;

function loadYoutubeAPI(): Promise<any> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API requires a browser'));
  }

  const win = window as Window & {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  };

  if (win.YT?.Player) {
    return Promise.resolve(win.YT);
  }

  if (youtubeApiPromise) {
    return youtubeApiPromise;
  }

  youtubeApiPromise = new Promise((resolve, reject) => {
    let checkInterval: NodeJS.Timeout | null = null;
    
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://www.youtube.com/iframe_api"]'
    );

    const cleanup = () => {
      youtubeApiPromise = null;
      if (checkInterval) {
        clearInterval(checkInterval);
        checkInterval = null;
      }
      const scripts = document.querySelectorAll<HTMLScriptElement>('script[src^="https://www.youtube.com/iframe_api"]');
      scripts.forEach(s => {
        if (s.parentNode) s.parentNode.removeChild(s);
      });
      // Xóa đối tượng YT để script có thể khởi tạo lại từ đầu nếu bị lỗi giữa chừng
      if (win.YT) {
        try {
          delete win.YT;
        } catch(e) {
          win.YT = undefined;
        }
      }
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out loading YouTube IFrame API'));
    }, 30000);

    const previousCallback = win.onYouTubeIframeAPIReady;

    win.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      if (checkInterval) clearInterval(checkInterval);
      previousCallback?.();

      if (!win.YT?.Player) {
        cleanup();
        reject(new Error('YouTube API loaded without YT.Player'));
        return;
      }

      resolve(win.YT);
    };

    if (existingScript) {
      checkInterval = setInterval(() => {
        if (win.YT?.Player) {
          clearInterval(checkInterval!);
          window.clearTimeout(timeout);
          resolve(win.YT);
        }
      }, 500);
      return;
    }

    const script = document.createElement('script');
    // Keep the stable URL so browsers can reuse the cached IFrame API script.
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;

    script.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      reject(new Error('Failed to load YouTube IFrame API'));
    };

    document.head.appendChild(script);
  });

  return youtubeApiPromise;
}

export default function YoutubePlayer({
  roomId,
  itemId = null,
  videoId,
  isPlaying,
  seekTime,
  reloadToken = 0,
  isHost,
  onSeek,
  onTogglePlayback,
  duration,
  reactions = [],
  viewMode = 'video',
  isWaitingForOthers = false,
  waitingCount = 0,
  onPlayerStateChange,
  onVideoEnded,
  onVideoTitleLoaded,
  onTimeUpdate,
}: YoutubePlayerProps) {
  ReactDOM.preconnect('https://www.youtube.com');
  ReactDOM.preconnect('https://www.youtube-nocookie.com');

  const playerContainerId = `yt-player-${roomId}`;
  const playerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [waitingSeconds, setWaitingSeconds] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [seekPreviewTime, setSeekPreviewTime] = useState<number | null>(null);
  const [playerDuration, setPlayerDuration] = useState(0);
  const [fetchedDuration, setFetchedDuration] = useState<string | undefined>(undefined);
  const [playerFailure, setPlayerFailure] = useState<PlayerFailure | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const endedTriggeredRef = useRef<string | null>(null);
  const seekPreviewTimeRef = useRef<number | null>(null);

  // Tự động kích hoạt phát nhạc khi người dùng click bất kỳ đâu trên trang (bỏ chặn autoplay)
  useEffect(() => {
    if (!isAutoplayBlocked || !playerReady || !playerRef.current) return;

    const handleGlobalClick = () => {
      const player = playerRef.current;
      if (player && typeof player.playVideo === 'function') {
        try {
          setIsMuted(false);
          setIsAutoplayBlocked(false);
          player.unMute();
          player.playVideo();
        } catch (e) {
          console.warn('[Autoplay] Không thể phát nhạc qua click toàn cục:', e);
        }
      }
    };

    // Lắng nghe cả click và touch
    document.addEventListener('click', handleGlobalClick, { once: true });
    document.addEventListener('touchstart', handleGlobalClick, { once: true });

    return () => {
      document.removeEventListener('click', handleGlobalClick);
      document.removeEventListener('touchstart', handleGlobalClick);
    };
  }, [isAutoplayBlocked, playerReady]);

  const trackKey = itemId || videoId || null;
  const lastLoadedTrackKeyRef = useRef<string | null>(null);

  // Reset ended trigger when queue item or videoId changes
  useEffect(() => {
    endedTriggeredRef.current = null;
    setPlayerFailure(null);
  }, [trackKey]);

  // Use refs to store changing props to avoid stale closures in player callbacks
  const latestProps = useRef({
    trackKey,
    videoId,
    isPlaying,
    seekTime,
    onPlayerStateChange,
    onVideoEnded,
    onVideoTitleLoaded,
    onTimeUpdate,
  });

  useEffect(() => {
    latestProps.current = {
      trackKey,
      videoId,
      isPlaying,
      seekTime,
      onPlayerStateChange,
      onVideoEnded,
      onVideoTitleLoaded,
      onTimeUpdate,
    };
  }, [trackKey, videoId, isPlaying, seekTime, onPlayerStateChange, onVideoEnded, onVideoTitleLoaded, onTimeUpdate]);

  // Convert duration string (e.g., "03:45" or "01:15:30") to seconds
  const parseDurationToSeconds = (durationStr?: string): number => {
    if (!durationStr) return 0;
    const parts = durationStr.split(':').map(Number);
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  };

  // Try to fetch duration lazily if it was missing
  useEffect(() => {
    if (videoId && !duration) {
      fetch(`/api/video-info?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`)
        .then(res => res.json())
        .then(data => {
          if (data.duration) setFetchedDuration(data.duration);
        })
        .catch(() => {});
    } else {
      setFetchedDuration(undefined);
    }
  }, [videoId, duration]);

  const activeDuration = duration || fetchedDuration;
  const totalDurationSeconds = parseDurationToSeconds(activeDuration);

  const initialSeekRef = useRef<number | null>(null);
  const pendingSeekRef = useRef<{ time: number; setAt: number } | null>(null);
  const reloadingRef = useRef<boolean>(false);
  const previousReloadTokenRef = useRef(reloadToken);

  // Initialize YouTube IFrame Player
  useEffect(() => {
    if (!roomId) return;

    let player: any = null;
    let cancelled = false;
    let playerApiLoaded = false;
    let playerReadyTimeout: number | null = null;
    setPlayerReady(false);
    setPlayerFailure(null);
    setIsAutoplayBlocked(false);
    setIsBuffering(Boolean(latestProps.current.videoId));

    loadYoutubeAPI()
      .then((YT) => {
        if (cancelled) return;
        playerApiLoaded = true;

        const playerConfig: any = {
          height: '100%',
          width: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: latestProps.current.isPlaying ? 1 : 0,
            controls: 0,        // Hide native controls
            disablekb: 1,       // Disable keyboard controls
            fs: 0,              // Disable fullscreen button
            rel: 0,             // Don't show related videos
            showinfo: 0,
            iv_load_policy: 3,
            origin: typeof window !== 'undefined' ? window.location.origin : '',
          },
          events: {
            onReady: (event: any) => {
              if (cancelled) return;
              if (playerReadyTimeout !== null) {
                window.clearTimeout(playerReadyTimeout);
                playerReadyTimeout = null;
              }
              playerRef.current = event.target;
              setPlayerReady(true);
              setPlayerFailure(null);
              setIsRetrying(false);
              event.target.setVolume(isMuted ? 0 : volume);
              
              const currentVideoId = latestProps.current.videoId;
              if (currentVideoId) {
                lastLoadedTrackKeyRef.current = latestProps.current.trackKey;
                const currentSeekTime = latestProps.current.seekTime;
                if (initialSeekRef.current !== null) {
                  event.target.seekTo(initialSeekRef.current, true);
                  setCurrentTime(Math.floor(initialSeekRef.current));
                  initialSeekRef.current = null;
                } else if (currentSeekTime !== null && currentSeekTime !== undefined) {
                  event.target.seekTo(currentSeekTime, true);
                  setCurrentTime(Math.floor(currentSeekTime));
                }

                if (latestProps.current.isPlaying) {
                  event.target.playVideo();
                } else {
                  event.target.pauseVideo();
                }

                // Trigger video title loading
                if (typeof event.target.getVideoData === 'function') {
                  const videoData = event.target.getVideoData();
                  if (videoData && videoData.title) {
                    latestProps.current.onVideoTitleLoaded(currentVideoId, videoData.title);
                  }
                }
              }
            },
            onStateChange: (event: any) => {
              if (cancelled) return;
              
              const currentVideoId = latestProps.current.videoId;
              const current = event.target.getCurrentTime?.() ?? 0;
              
              if (event.data === YT.PlayerState.PLAYING) {
                setIsBuffering(false);
                setIsAutoplayBlocked(false);
                setPlayerFailure(null);
                setIsRetrying(false);
                reloadingRef.current = false;

                if (pendingSeekRef.current) {
                  const pending = pendingSeekRef.current;
                  pendingSeekRef.current = null;
                  const elapsed = (Date.now() - pending.setAt) / 1000;
                  const adjustedTarget = Math.max(0, pending.time + elapsed);
                  if (Math.abs(current - adjustedTarget) > 1.5) {
                    event.target.seekTo(adjustedTarget, true);
                    setCurrentTime(Math.floor(adjustedTarget));
                    latestProps.current.onPlayerStateChange('PLAYING', adjustedTarget);
                  } else {
                    latestProps.current.onPlayerStateChange('PLAYING', current);
                  }
                } else {
                  latestProps.current.onPlayerStateChange('PLAYING', current);
                }
                
                // Revert manual play if app state is paused
                if (!latestProps.current.isPlaying) {
                  event.target.pauseVideo();
                }
                
                // Trigger title load if not loaded yet
                if (currentVideoId && typeof event.target.getVideoData === 'function') {
                  const videoData = event.target.getVideoData();
                  if (videoData && videoData.title) {
                    latestProps.current.onVideoTitleLoaded(currentVideoId, videoData.title);
                  }
                }
              } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.CUED) {
                setIsBuffering(false);
                reloadingRef.current = false;

                if (pendingSeekRef.current && !latestProps.current.isPlaying) {
                  const pending = pendingSeekRef.current;
                  pendingSeekRef.current = null;
                  if (Math.abs(current - pending.time) > 1.5) {
                    event.target.seekTo(pending.time, true);
                    setCurrentTime(Math.floor(pending.time));
                  }
                }

                if (event.data === YT.PlayerState.PAUSED) {
                  const dur = event.target.getDuration?.() ?? 0;
                  const activeKey = latestProps.current.trackKey;
                  if (dur > 0 && current >= dur - 1.5 && activeKey) {
                    if (endedTriggeredRef.current !== activeKey) {
                      endedTriggeredRef.current = activeKey;
                      latestProps.current.onVideoEnded();
                    }
                    return;
                  }

                  latestProps.current.onPlayerStateChange('PAUSED', current);
                  
                  // Revert manual pause if app state is playing
                  if (latestProps.current.isPlaying) {
                    event.target.playVideo();
                    setIsAutoplayBlocked(true); // Autoplay might be blocked by browser
                  }
                }
              } else if (event.data === YT.PlayerState.BUFFERING || event.data === YT.PlayerState.UNSTARTED) {
                setIsBuffering(true);
              } else if (event.data === YT.PlayerState.ENDED) {
                setIsBuffering(false);
                reloadingRef.current = false;
                const activeKey = latestProps.current.trackKey;
                if (activeKey && endedTriggeredRef.current !== activeKey) {
                  endedTriggeredRef.current = activeKey;
                  latestProps.current.onVideoEnded();
                }
              }
            },
            onAutoplayBlocked: () => {
              if (cancelled) return;
              setIsAutoplayBlocked(true);
              // Tự động tắt tiếng và phát tiếp để đồng bộ video, sau đó người dùng click bất cứ đâu sẽ tự bật lại tiếng
              try {
                if (playerRef.current && typeof playerRef.current.mute === 'function') {
                  playerRef.current.mute();
                  setIsMuted(true);
                  playerRef.current.playVideo();
                }
              } catch (e) {
                console.warn('[Autoplay] Lỗi tự động tắt tiếng:', e);
              }
            },
            onError: (errEvent: any) => {
              const rawErrorCode = errEvent?.data;
              const reportedCode = typeof rawErrorCode === 'number'
                ? rawErrorCode
                : typeof rawErrorCode === 'string'
                  ? Number(rawErrorCode)
                  : Number.NaN;
              const errorCode = Number.isFinite(reportedCode) ? reportedCode : null;
              console.warn('YouTube player error:', errEvent?.data);
              setPlayerFailure(getYoutubePlayerFailure(errorCode));
              setIsBuffering(false);
              setIsRetrying(false);
            }
          }
        };

        const initialVideoId = latestProps.current.videoId;
        if (initialVideoId) {
          playerConfig.videoId = initialVideoId;
        }

        if (containerRef.current) {
          playerReadyTimeout = window.setTimeout(() => {
            if (cancelled || playerRef.current) return;
            setPlayerFailure({
              title: 'YouTube chưa phản hồi',
              message: 'Trình phát chưa khởi động xong. Kiểm tra kết nối rồi thử lại.',
              retryable: true,
            });
            setIsBuffering(false);
            setIsRetrying(false);
          }, 25_000);
          player = new YT.Player(containerRef.current, playerConfig);
        } else {
          console.error("Player container ref is missing");
          setPlayerFailure({
            title: 'Không tìm thấy khung phát',
            message: 'Hãy tải lại phòng để khởi tạo lại trình phát.',
            retryable: true,
          });
          setIsBuffering(false);
          setIsRetrying(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (playerReadyTimeout !== null) {
            window.clearTimeout(playerReadyTimeout);
            playerReadyTimeout = null;
          }
          console.error('Failed to load YouTube API:', err);
          setPlayerFailure({
            title: playerApiLoaded ? 'Không khởi tạo được YouTube player' : 'Không tải được YouTube API',
            message: playerApiLoaded
              ? 'YouTube đã tải nhưng trình phát không khởi động được. Hãy thử kết nối lại.'
              : 'Muzik không tải được trình phát YouTube. Kiểm tra kết nối mạng rồi thử lại.',
            retryable: true,
          });
          setIsBuffering(false);
          setIsRetrying(false);
        }
      });

    return () => {
      cancelled = true;
      if (playerReadyTimeout !== null) {
        window.clearTimeout(playerReadyTimeout);
      }
      if (player && typeof player.destroy === 'function') {
        player.destroy();
      }
      playerRef.current = null;
    };
  }, [roomId, retryCount]);

  // Surface a stalled video after a sustained buffering period. The iframe does not
  // expose its internal network failures, so report the player state rather than
  // guessing which YouTube endpoint failed.
  useEffect(() => {
    if (!videoId || !playerReady || !isBuffering || isWaitingForOthers || playerFailure) {
      return;
    }

    const timeout = window.setTimeout(() => {
      let state: number | undefined;
      try {
        state = playerRef.current?.getPlayerState?.();
      } catch {
        state = undefined;
      }

      if (state === -1 || state === 3) {
        setPlayerFailure({
          title: 'Video tải quá lâu',
          message: 'Trình phát chưa bắt đầu phát. Kiểm tra kết nối mạng hoặc thử tải lại video.',
          retryable: true,
        });
        setIsBuffering(false);
      }
    }, 30_000);

    return () => window.clearTimeout(timeout);
  }, [videoId, playerReady, isBuffering, isWaitingForOthers, playerFailure]);

  // Handle videoId updates
  useEffect(() => {
    if (!playerReady || !playerRef.current) return;
    const player = playerRef.current;

    if (!videoId) {
      player.stopVideo();
      return;
    }

    const data = player.getVideoData?.();
    const currentVideoId = data?.video_id ?? '';

    if (currentVideoId !== videoId || lastLoadedTrackKeyRef.current !== trackKey) {
      lastLoadedTrackKeyRef.current = trackKey;
      setIsAutoplayBlocked(false); // Reset trạng thái chặn autoplay khi chuyển bài
      setIsBuffering(true); // Indicate loading for new video
      const startSeconds = seekTime ?? 0;
      const intStart = Math.max(0, Math.floor(startSeconds));
      reloadingRef.current = true;
      pendingSeekRef.current = startSeconds > 0 ? { time: startSeconds, setAt: Date.now() } : null;
      if (isPlaying) {
        player.loadVideoById({
          videoId,
          startSeconds: intStart,
        });
      } else {
        player.cueVideoById({
          videoId,
          startSeconds: intStart,
        });
      }
    }
  }, [videoId, trackKey, playerReady]);

  // A forced room sync should seek directly when the player is healthy on the
  // same video, and only reload the iframe if it is on a different video or stalled.
  useEffect(() => {
    if (previousReloadTokenRef.current === reloadToken) return;
    if (!playerReady || !playerRef.current || !videoId) return;
    previousReloadTokenRef.current = reloadToken;

    const player = playerRef.current;
    const targetTime = latestProps.current.seekTime ?? player.getCurrentTime?.() ?? 0;
    const loadedVideoId = player.getVideoData?.()?.video_id ?? '';
    const state = player.getPlayerState?.();
    const isHealthySameVideo =
      loadedVideoId === videoId && (state === 1 || state === 2 || state === 5);

    setIsAutoplayBlocked(false);

    if (isHealthySameVideo) {
      reloadingRef.current = false;
      pendingSeekRef.current = null;
      player.seekTo(targetTime, true);
      setCurrentTime(Math.floor(targetTime));
      if (latestProps.current.isPlaying) {
        player.playVideo();
      } else {
        player.pauseVideo();
      }
      return;
    }

    const intStart = Math.max(0, Math.floor(targetTime));
    reloadingRef.current = true;
    pendingSeekRef.current = targetTime > 0 ? { time: targetTime, setAt: Date.now() } : null;
    setIsBuffering(true);
    if (latestProps.current.isPlaying) {
      player.loadVideoById({ videoId, startSeconds: intStart });
    } else {
      player.cueVideoById({ videoId, startSeconds: intStart });
    }
  }, [reloadToken, videoId, playerReady]);

  // Handle play/pause state change
  useEffect(() => {
    if (!playerReady || !playerRef.current || !videoId) return;
    const player = playerRef.current;
    if (isPlaying) {
      player.playVideo();
    } else {
      player.pauseVideo();
    }
  }, [isPlaying, videoId, playerReady]);

  // Handle seekTime updates
  useEffect(() => {
    if (seekTime !== null && seekTime !== undefined) {
      if (playerReady && playerRef.current && videoId) {
        if (reloadingRef.current) {
          pendingSeekRef.current = { time: seekTime, setAt: Date.now() };
          setCurrentTime(Math.floor(seekTime));
          return;
        }
        playerRef.current.seekTo(seekTime, true);
        setCurrentTime(Math.floor(seekTime));
        if (isPlaying) {
          playerRef.current.playVideo();
        }
      } else {
        initialSeekRef.current = seekTime;
      }
    }
  }, [seekTime, videoId, playerReady, isPlaying]);


  // Handle volume/mute updates
  useEffect(() => {
    if (!playerReady || !playerRef.current) return;
    if (isMuted) {
      playerRef.current.mute();
    } else {
      playerRef.current.unMute();
      playerRef.current.setVolume(volume);
    }
  }, [volume, isMuted, playerReady]);

  // Autoplay fallback check
  useEffect(() => {
    if (!playerReady || !isPlaying || !videoId) return;

    const checkTimeout = setTimeout(() => {
      if (playerRef.current) {
        const state = playerRef.current.getPlayerState?.();
        // If state is not PLAYING (1) and not BUFFERING (3), show autoplay block overlay
        if (state !== 1 && state !== 3) {
          setIsAutoplayBlocked(true);
        }
      }
    }, 2500);

    return () => clearTimeout(checkTimeout);
  }, [playerReady, isPlaying, videoId]);

  // Poll current time and trigger parent callback
  useEffect(() => {
    if (!playerReady || !playerRef.current || !isPlaying || !videoId) return;

    const interval = setInterval(() => {
      const player = playerRef.current;
      if (player && typeof player.getCurrentTime === 'function') {
        const time = player.getCurrentTime();
        setCurrentTime(Math.floor(time));
        latestProps.current.onTimeUpdate?.(time);

        // Fallback: If time reaches near the end or player is ENDED (0)
        // (especially common in hidden iframe / Audio Only mode, or background tabs)
        const dur = player.getDuration() || totalDurationSeconds;
        const state = player.getPlayerState?.();
        const activeKey = latestProps.current.trackKey;
        if (!reloadingRef.current && activeKey && (state === 0 || (dur > 0 && time >= dur - 1.5))) {
          if (endedTriggeredRef.current !== activeKey) {
            endedTriggeredRef.current = activeKey;
            latestProps.current.onVideoEnded();
          }
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isPlaying, videoId, playerReady, totalDurationSeconds]);

  // Poll duration if missing
  useEffect(() => {
    if (!playerReady || !playerRef.current || !videoId) {
      setPlayerDuration(0);
      return;
    }

    const interval = setInterval(() => {
      const player = playerRef.current;
      if (player && typeof player.getDuration === 'function') {
        const dur = player.getDuration();
        if (dur > 0) {
          setPlayerDuration(dur);
          clearInterval(interval);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [videoId, playerReady]);

  // Track waiting time for UI countdown
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isWaitingForOthers) {
      setWaitingSeconds(0);
      interval = setInterval(() => {
        setWaitingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setWaitingSeconds(0);
    }
    return () => clearInterval(interval);
  }, [isWaitingForOthers]);

  const activeDurationSeconds = totalDurationSeconds || playerDuration;
  const activeDurationFormatted = activeDuration || (activeDurationSeconds ? formatTime(activeDurationSeconds) : undefined);
  const displayedTime = seekPreviewTime ?? currentTime;
  const sliderTime = activeDurationSeconds > 0
    ? Math.min(activeDurationSeconds, Math.max(0, displayedTime))
    : 0;
  const progressRatio = activeDurationSeconds > 0
    ? Math.min(1, Math.max(0, sliderTime / activeDurationSeconds))
    : 0;

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    setVolume(val);
    if (val > 0) setIsMuted(false);
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
  };

  const handleSeekPreviewChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(event.target.value);
    seekPreviewTimeRef.current = time;
    setSeekPreviewTime(time);
  };

  const commitSeek = () => {
    const time = seekPreviewTimeRef.current;
    if (time === null) return;

    seekPreviewTimeRef.current = null;
    setSeekPreviewTime(null);
    if (isHost) onSeek(time);
  };

  return (
    <div className="flex flex-col h-full gap-3">
      <div className="flex justify-between items-center">
        <span className="text-xs text-ink-secondary flex items-center gap-2 font-semibold uppercase tracking-wider">
          <Music size={15} className="text-accent" />
          {viewMode === 'video' ? 'Phòng Chiếu Video (YouTube)' : 'Đài Phát Nhạc (Audio Only)'}
        </span>
      </div>

      {/* PLAYER / VISUALIZER CONTAINER */}
      <div className="relative w-full flex-1 min-h-0 rounded-xl overflow-hidden bg-[#0B0B0D] border border-line-subtle flex flex-col items-center justify-center p-4 sm:p-6">
        {/* Browser Autoplay Block Overlay */}
        {isAutoplayBlocked && isPlaying && videoId && (
          <button
            type="button"
            className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0B0D]/85 backdrop-blur-md z-30 transition-opacity cursor-pointer p-6 text-center"
            onClick={() => {
              setIsAutoplayBlocked(false);
              setIsMuted(false);
              const player = playerRef.current;
              if (player && typeof player.playVideo === 'function') {
                player.unMute();
                player.playVideo();
              }
            }}
            title="Nhấn để tham gia phát nhạc"
          >
            <div className="w-16 h-16 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center mb-4 text-accent">
              <Volume2 size={28} />
            </div>
            <h3 className="font-semibold text-lg text-[#F5F3EE] mb-2">Bấm để tham gia nghe nhạc</h3>
            <p className="text-xs text-[#A8A49C] max-w-xs text-center leading-relaxed">
              Trình duyệt đã chặn phát âm thanh tự động. Nhấn vào đây để kết nối với luồng phát của phòng.
            </p>
          </button>
        )}

        {/* Waiting For Others Overlay */}
        {isWaitingForOthers && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0B0D]/85 backdrop-blur-sm z-30 p-6 text-center">
            <div className="w-14 h-14 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center mb-4 animate-spin-slow">
              <Hourglass size={26} className="text-accent" />
            </div>
            <h3 className="font-semibold text-base text-[#F5F3EE] mb-1">Đang chờ mọi người...</h3>
            <p className="text-xs text-[#A8A49C] text-center max-w-xs leading-relaxed">
              {waitingCount > 0
                ? `Còn ${waitingCount} người chưa nghe xong bài này.`
                : 'Tất cả đã nghe xong. Đang chuyển bài...'}
            </p>
            {waitingSeconds > 3 && (
              <p className="text-xs text-status-danger mt-2 font-mono tabular-nums bg-status-danger/10 px-2.5 py-1 rounded-md border border-status-danger/25">
                Sẽ tự động chuyển bài sau {Math.max(0, 15 - waitingSeconds)}s
              </p>
            )}
            <p className="text-xs text-[#A8A49C] mt-3 font-mono">
              Timeline chung • Chờ người cuối cùng
            </p>
          </div>
        )}

        {/* Player failure state takes priority over autoplay and loading states. */}
        {videoId && !isWaitingForOthers && playerFailure && (
          <div
            role="alert"
            aria-live="assertive"
            className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0B0D]/90 backdrop-blur-sm z-30 p-6 text-center"
          >
            <div className="w-12 h-12 rounded-full bg-status-danger/10 border border-status-danger/40 flex items-center justify-center mb-3 text-status-danger">
              <AlertCircle size={24} />
            </div>
            <h3 className="font-semibold text-sm text-status-danger mb-2">{playerFailure.title}</h3>
            <p className="text-xs text-[#A8A49C] max-w-sm text-center mb-3 leading-relaxed">
              {playerFailure.message}
            </p>
            {playerFailure.errorCode !== undefined && (
              <p className="text-xs text-[#A8A49C] mb-4">Mã lỗi YouTube: {playerFailure.errorCode}</p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {playerFailure.retryable && (
                <button
                  type="button"
                  disabled={isRetrying}
                  onClick={() => {
                    setIsRetrying(true);
                    setPlayerFailure(null);
                    setPlayerReady(false);
                    setIsBuffering(true);
                    setRetryCount(count => count + 1);
                  }}
                  className="px-4 py-2 bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-fg text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-wait min-h-[40px]"
                >
                  Thử kết nối lại
                </button>
              )}
              {playerFailure.openOnYouTube && (
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 border border-line-strong hover:bg-white/5 text-ink-primary text-xs font-semibold rounded-lg transition-colors min-h-[40px] inline-flex items-center gap-2"
                >
                  Mở trên YouTube <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Loading / Buffering Overlay */}
        {videoId && !isWaitingForOthers && !playerFailure && !isAutoplayBlocked && (isBuffering || !playerReady) && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0B0D]/75 backdrop-blur-sm z-30 p-6 text-center pointer-events-none"
          >
            <div className="w-10 h-10 rounded-full border-[3px] border-accent/25 border-t-accent animate-spin mb-3" />
            <h3 className="font-medium text-sm text-[#F5F3EE]">
              {isRetrying ? 'Đang kết nối lại với YouTube…' : playerReady ? 'Video đang tải…' : 'Đang kết nối với YouTube…'}
            </h3>
            <p className="text-xs text-[#A8A49C] max-w-xs mt-2 leading-relaxed">
              {playerReady
                ? 'Nếu video không bắt đầu phát, Muzik sẽ báo để bạn thử lại.'
                : 'Quá trình này có thể lâu hơn khi kết nối tới YouTube không ổn định.'}
            </p>
          </div>
        )}

        {/* Floating Reactions Overlay */}
        {reactions.map(reaction => (
          <div
            key={reaction.id}
            className="emoji-reaction"
            style={{
              left: `${reaction.x}%`,
              bottom: '10%',
              zIndex: 30
            }}
          >
            {reaction.emoji}
          </div>
        ))}

        {/* YouTube Iframe wrapper - styled according to viewMode */}
        <div
          className={viewMode === 'video' && videoId ? 'w-full h-full relative z-10' : 'pointer-events-none'}
          style={viewMode === 'video' && videoId ? {} : {
            width: '1px',
            height: '1px',
            position: 'absolute',
            left: '-9999px',
            opacity: 0.01,
            zIndex: 10
          }}
        >
          <div className="w-full h-full">
            <div ref={containerRef} id={playerContainerId} className="w-full h-full pointer-events-none" />
          </div>
          <button
            type="button"
            className={`absolute inset-0 z-20 h-full w-full appearance-none border-0 bg-transparent p-0 ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
            onClick={onTogglePlayback}
            disabled={!isHost || !videoId}
            aria-label="Tạm dừng hoặc phát tiếp video"
            title={isHost ? 'Nhấn để tạm dừng hoặc phát tiếp' : 'Chỉ chủ phòng điều khiển phát nhạc'}
          />
        </div>

        {/* Empty Room State */}
        {!videoId && (
          <div className="flex flex-col items-center justify-center text-center z-10">
            <div className="w-16 h-16 rounded-full bg-accent-soft border border-accent/25 flex items-center justify-center mb-4 text-accent">
              <Music size={28} />
            </div>
            <h3 className="font-semibold text-lg text-[#F5F3EE] mb-1.5">Phòng Đang Trống Nhạc</h3>
            <p className="text-xs text-[#A8A49C] max-w-xs leading-relaxed">
              Gõ lệnh <code className="bg-white/10 px-1.5 py-0.5 rounded font-mono text-accent">/play &lt;link video/playlist&gt;</code> hoặc tìm kiếm nhạc phía trên để phát cùng mọi người!
            </p>
          </div>
        )}

        {/* Vinyl & Visualizer shown ONLY in audio mode */}
        {videoId && viewMode === 'audio' && (
          <div className="flex flex-col items-center justify-center w-full h-full relative z-10">
            {/* Spinning Vinyl Record */}
            <div className="relative mb-6">
              <div
                className={`w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-[#141316] border-4 border-[#27272E] flex items-center justify-center relative overflow-hidden ${
                  isPlaying && !isBuffering ? 'animate-spin-slow' : ''
                }`}
              >
                <div className="absolute inset-2 rounded-full border border-[#F5F3EE]/[0.06]" />
                <div className="absolute inset-6 rounded-full border border-[#F5F3EE]/[0.06]" />
                <div className="absolute inset-10 rounded-full border border-[#F5F3EE]/[0.06]" />
                <div className="absolute inset-14 rounded-full border border-[#F5F3EE]/[0.06]" />
                <div className="w-12 h-12 rounded-full bg-accent text-accent-fg flex items-center justify-center border-2 border-[#141316] z-10">
                  <Music size={16} />
                </div>
              </div>
            </div>

            {/* Simulated Equalizer Waveform Bars */}
            <div className="flex items-end gap-1 h-12 mt-2 w-full justify-center max-w-sm px-4" aria-hidden="true">
              {Array.from({ length: 24 }).map((_, i) => {
                const delay = `${(i * 0.08).toFixed(2)}s`;
                const animationDuration = `${(0.5 + ((i * 13) % 8) / 10).toFixed(2)}s`;
                return (
                  <div
                    key={i}
                    className={`h-10 w-1 rounded-full origin-bottom transition-transform duration-300 motion-reduce:!animate-none ${
                      isPlaying ? 'bg-accent/80' : 'bg-[#27272E]'
                    }`}
                    style={
                      isPlaying
                        ? {
                            animation: `equalize ${animationDuration} ease-in-out ${delay} infinite alternate`,
                          }
                        : {
                            transform: 'scaleY(0.2)',
                          }
                    }
                  />
                );
              })}
            </div>

            <div className="text-xs text-ink-secondary font-mono tracking-wider mt-4 flex items-center gap-2 bg-elevated border border-line-subtle px-3 py-1 rounded-full">
              <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-status-live animate-pulse' : 'bg-status-warn'}`} />
              <span>{isPlaying ? 'ON AIR' : 'PAUSED'}</span>
            </div>
          </div>
        )}
      </div>

      {/* UNIFIED TIMELINE & VOLUME CONTROL BAR */}
      {videoId && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5 bg-surface border border-line-subtle rounded-xl px-4 py-2.5 shrink-0">
          {/* TIMELINE COMPONENT */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {/* Current Time */}
            <span className="text-xs font-mono tabular-nums text-ink-secondary select-none shrink-0">
              {formatTime(sliderTime)}
            </span>

            {/* Slider track */}
            <div
              className={`relative flex-1 group ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              title={isHost ? 'Kéo để tua video' : 'Chỉ chủ phòng được tua video'}
            >
              <div className="w-full h-1.5 rounded-full bg-subtle overflow-hidden relative">
                {activeDurationSeconds > 0 ? (
                  <div
                    className="h-full w-full rounded-full bg-accent origin-left"
                    style={{
                      transform: `scaleX(${progressRatio})`,
                    }}
                  />
                ) : (
                  <div
                    className="h-full rounded-full w-1/3 absolute bg-accent/60"
                    style={{
                      animation: 'shimmerProgress 2s ease-in-out infinite',
                    }}
                  />
                )}
              </div>

              {activeDurationSeconds > 0 && (
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-ink-primary border-2 border-accent pointer-events-none shadow-sm"
                  style={{
                    left: `clamp(0px, calc(${progressRatio * 100}% - 7px), calc(100% - 14px))`,
                  }}
                />
              )}

              <input
                type="range"
                min={0}
                max={activeDurationSeconds}
                step={1}
                value={sliderTime}
                disabled={!isHost || activeDurationSeconds <= 0}
                onChange={handleSeekPreviewChange}
                onPointerUp={commitSeek}
                onKeyUp={commitSeek}
                onBlur={commitSeek}
                aria-label="Tua video"
                aria-valuetext={`${formatTime(sliderTime)} / ${activeDurationFormatted || '--:--'}`}
                style={{ touchAction: 'none' }}
                className="absolute inset-x-0 top-1/2 z-10 h-10 w-full -translate-y-1/2 opacity-0 disabled:cursor-default cursor-pointer touch-none"
                title={isHost ? 'Kéo để tua video (chỉ chủ phòng)' : 'Chỉ chủ phòng được tua video'}
              />
            </div>

            {/* Total Duration */}
            <span className="text-xs font-mono tabular-nums text-ink-secondary select-none shrink-0">
              {activeDurationFormatted || '--:--'}
            </span>
          </div>

          {/* VOLUME COMPONENT */}
          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-52 sm:border-l sm:border-line-subtle sm:pl-3">
            <button
              type="button"
              onClick={toggleMute}
              className="flex items-center justify-center text-ink-secondary hover:text-ink-primary bg-elevated hover:bg-subtle border border-line-subtle w-9 h-9 rounded-lg transition-colors cursor-pointer shrink-0"
              aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              title={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX size={16} />
              ) : volume < 50 ? (
                <Volume1 size={16} />
              ) : (
                <Volume2 size={16} />
              )}
            </button>
            <input
              type="range"
              min="0"
              max="100"
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              aria-label="Âm lượng"
              className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer accent-[var(--accent)]"
              style={{
                background: `linear-gradient(to right, var(--accent) ${isMuted ? 0 : volume}%, var(--bg-subtle) ${isMuted ? 0 : volume}%)`,
                accentColor: 'var(--accent)',
              }}
              title={`Âm lượng: ${isMuted ? 0 : volume}%`}
            />
            <span className="text-xs text-ink-secondary font-mono tabular-nums text-right shrink-0 w-10">
              {isMuted ? 0 : volume}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
