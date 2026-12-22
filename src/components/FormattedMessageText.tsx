import React from 'react';

interface FormattedMessageTextProps {
  content: string;
  highlightQuery?: string;
  isActiveMatch?: boolean;
  isRegex?: boolean;
  variant?: 'default' | 'on-indigo';
}

function renderHighlightedSegment(
  text: string,
  highlightQuery?: string,
  isActiveMatch?: boolean,
  isRegex?: boolean
): React.ReactNode {
  if (!highlightQuery || !highlightQuery.trim()) return text;

  try {
    const pattern = isRegex
      ? new RegExp(`(${highlightQuery})`, 'gi')
      : new RegExp(`(${highlightQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(pattern);
    if (parts.length <= 1) return text;

    return parts.map((part, idx) => {
      if (idx % 2 === 1) {
        return (
          <mark
            key={idx}
            className={
              isActiveMatch
                ? 'rounded-xs bg-amber-300 text-slate-950 px-0.5 font-medium'
                : 'rounded-xs bg-amber-200 text-slate-950 px-0.5'
            }
          >
            {part}
          </mark>
        );
      }
      return part;
    });
  } catch {
    return text;
  }
}

const FormattedMessageTextComponent: React.FC<FormattedMessageTextProps> = ({
  content,
  highlightQuery,
  isActiveMatch,
  isRegex,
  variant = 'default',
}) => {
  const paragraphs = content.split(/\n{2,}/);
  const italicClass =
    variant === 'on-indigo'
      ? 'italic text-white/85'
      : 'italic text-slate-600 dark:text-slate-300/90';

  return (
    <div className="space-y-2.5 text-[14.5px] leading-[1.6] break-words">
      {paragraphs.map((para, pIdx) => {
        const lines = para.split('\n');
        return (
          <p key={pIdx}>
            {lines.map((line, lIdx) => {
              const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
              return (
                <React.Fragment key={lIdx}>
                  {tokens.map((token, tIdx) => {
                    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
                      return (
                        <strong key={tIdx} className="font-semibold">
                          {renderHighlightedSegment(
                            token.slice(2, -2),
                            highlightQuery,
                            isActiveMatch,
                            isRegex
                          )}
                        </strong>
                      );
                    }
                    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
                      return (
                        <em key={tIdx} className={italicClass}>
                          {renderHighlightedSegment(
                            token.slice(1, -1),
                            highlightQuery,
                            isActiveMatch,
                            isRegex
                          )}
                        </em>
                      );
                    }
                    return (
                      <React.Fragment key={tIdx}>
                        {renderHighlightedSegment(token, highlightQuery, isActiveMatch, isRegex)}
                      </React.Fragment>
                    );
                  })}
                  {lIdx < lines.length - 1 && <br />}
                </React.Fragment>
              );
            })}
          </p>
        );
      })}
    </div>
  );
};

export const FormattedMessageText = React.memo(FormattedMessageTextComponent);
