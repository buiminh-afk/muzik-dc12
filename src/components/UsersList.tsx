'use client';

import { Users, Crown, FastForward } from 'lucide-react';

export interface RoomUser {
  presence_ref: string;
  username: string;
  color: string;
  joinedAt: string;
  isHost?: boolean;
  videoFinished?: boolean;
  finishedItemId?: string | null;
  votedToSkip?: boolean;
  clientId?: string;
}

interface UsersListProps {
  users: RoomUser[];
  myClientId: string;
}

export default function UsersList({ users, myClientId }: UsersListProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-2 mb-3 shrink-0">
        <Users size={16} className="text-accent shrink-0" aria-hidden="true" />
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary flex-1 tabular-nums">
          Trực tuyến ({users.length})
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-2">
        {users.map((user) => {
          const isMe = user.clientId === myClientId;
          const firstLetter = user.username.charAt(0).toUpperCase();

          return (
            <div
              key={user.presence_ref}
              className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                isMe
                  ? 'bg-accent-soft border-accent/30'
                  : 'bg-elevated/60 border-line-subtle'
              }`}
            >
              {/* Avatar với viền màu nhận diện */}
              <div className="relative shrink-0">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-ink-primary border-2"
                  style={{
                    backgroundColor: `${user.color}24`,
                    borderColor: user.color,
                  }}
                >
                  {firstLetter}
                </div>
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-status-live border-2 border-surface"
                  aria-hidden="true"
                />
              </div>

              {/* Username & badges */}
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <span
                  className={`text-sm truncate ${
                    isMe ? 'text-accent font-semibold' : 'text-ink-primary font-medium'
                  }`}
                  title={user.username}
                >
                  {user.username}
                </span>
                {isMe && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent-soft text-accent shrink-0">
                    Bạn
                  </span>
                )}
                {user.isHost && (
                  <span title="Chủ phòng" className="inline-flex items-center shrink-0">
                    <Crown
                      size={14}
                      className="text-status-warn shrink-0"
                      aria-label="Chủ phòng"
                    />
                  </span>
                )}
                {user.votedToSkip && (
                  <span title="Đã bỏ phiếu skip" className="inline-flex items-center shrink-0">
                    <FastForward
                      size={13}
                      className="text-status-warn shrink-0"
                      aria-label="Đã bỏ phiếu bỏ qua"
                    />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
