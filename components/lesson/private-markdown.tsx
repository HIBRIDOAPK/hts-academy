import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// HTS author content is untrusted. Never use an MDX evaluator, raw HTML
// plugin or custom URL transformer here. The default URL policy is retained.
export default function PrivateMarkdown({ source }: { source: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
      table: ({ children }) => <div className="overflow-x-auto"><table>{children}</table></div>,
      img: ({ src, alt, title }) => typeof src === 'string' && src
        ? <img src={src} alt={alt ?? ''} title={title} loading="lazy" referrerPolicy="no-referrer" />
        : null,
      a: ({ href, title, children }) => <a href={href || undefined} title={title} rel="noreferrer">{children}</a>,
    }}>{source}</Markdown>
  )
}
