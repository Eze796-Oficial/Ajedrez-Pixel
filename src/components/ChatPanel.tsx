import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage, GameMode, PieceColor } from '../shared/types';
import { PixelPiece } from './PixelPieces';

interface ChatPanelProps {
  messages: ChatMessage[];
  mySeatIndex: 0 | 1;
  mode: GameMode;
  typingUser: string | null;
  onSendMessage: (text: string) => void;
  onTypingChange: (isTyping: boolean) => void;
}

const VERSUS_QUICK_REPLIES = [
  '¡Buena jugada!',
  '¡Suerte!',
  '¡Buen juego!',
  '¿Revancha?',
];

const COOP_QUICK_REPLIES = [
  '¡Buena jugada!',
  '¡Mueve esa pieza!',
  '¡Cuidado con el rey!',
  '¡Buen equipo!',
];

const TRAINING_QUICK_REPLIES = [
  '¡Gracias Coach!',
  '¿Qué opinas?',
  'Google En Passant',
  '¡No pasarás!',
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  mySeatIndex,
  mode,
  typingUser,
  onSendMessage,
  onTypingChange,
}) => {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, typingUser]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDraft(val);
    onTypingChange(val.trim().length > 0);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (val.trim().length > 0) {
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 1800);
    }
  };

  const submitMessage = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    onSendMessage(clean);
    setDraft('');
    onTypingChange(false);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMessage(draft);
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  };

  const quickReplies =
    mode === 'coop'
      ? COOP_QUICK_REPLIES
      : mode === 'training'
        ? TRAINING_QUICK_REPLIES
        : VERSUS_QUICK_REPLIES;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Message stream */}
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto pixel-scroll px-3 py-2.5 space-y-2.5"
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center px-4">
            <p className="text-xs text-[#8D869E]">
              {mode === 'coop'
                ? 'Coordina jugadas con tu aliado en tiempo real.'
                : 'El chat de la sala está listo. Envía un mensaje a tu rival.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.type === 'system') {
              return (
                <div
                  key={msg.id}
                  className="py-1 px-2 text-[11px] leading-relaxed text-[#A79FB8] bg-[#14131B] border border-[#272434] text-center"
                >
                  {msg.text}
                </div>
              );
            }

            const isMine =
              msg.senderSeat !== undefined && msg.senderSeat !== 'system'
                ? msg.senderSeat === mySeatIndex
                : false;
            const pieceColor: PieceColor = msg.senderColor === 'b' ? 'b' : 'w';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-0.5 text-[11px] text-[#9A92AC]">
                  <span className="w-3.5 h-3.5 inline-block shrink-0">
                    <PixelPiece type="p" color={pieceColor} />
                  </span>
                  <span className="font-medium text-[#D6CFC2]">
                    {msg.senderName}
                  </span>
                  {mode === 'coop' && (
                    <span className="text-[10px] text-[#E5A93B]">
                      {msg.senderSeat === 0 ? 'J1' : 'J2'}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-[10px]">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
                <div
                  className={`max-w-[88%] px-2.5 py-1.5 text-[13px] leading-snug break-words border ${
                    isMine
                      ? 'bg-[#2E293D] border-[#4A4263] text-[#F5EFE4]'
                      : 'bg-[#171520] border-[#2C283B] text-[#E6DFD3]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}

        {typingUser && (
          <div className="text-[11px] text-[#E5A93B] italic px-1">
            {typingUser} está escribiendo...
          </div>
        )}
      </div>

      {/* Quick chat phrases */}
      <div className="px-3 py-1.5 border-t border-[#272436] bg-[#17151F] flex items-center gap-1.5 overflow-x-auto pixel-scroll">
        {quickReplies.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => submitMessage(phrase)}
            className="px-2 py-1 text-[11px] font-medium bg-[#252232] hover:bg-[#312D42] text-[#D8D0C2] border border-[#363248] whitespace-nowrap shrink-0 transition-colors"
          >
            {phrase}
          </button>
        ))}
      </div>

      {/* Chat input form */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-[#2D293D] bg-[#15141C] flex items-center gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={handleInputChange}
          maxLength={300}
          placeholder={
            mode === 'coop'
              ? 'Coordina con tu amigo...'
              : mode === 'training'
                ? 'Comenta con Coach Pixel...'
                : 'Escribe un mensaje...'
          }
          aria-label="Mensaje de chat"
          className="flex-1 min-w-0 bg-[#1D1B26] border-2 border-[#322E44] focus:border-[#E5A93B] focus:outline-none px-2.5 py-2 text-sm text-[#F2ECE1] placeholder-[#78718A]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Enviar mensaje"
          className="pixel-btn bg-[#E5A93B] text-[#14131A] px-3 py-2 flex items-center justify-center shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
