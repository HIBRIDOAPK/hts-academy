// Normal links and GET forms keep history and deep links working without Next's server.
export function Link({ prefetch, ...props }) {
  return <a {...props} />
}
export function Form({ prefetch, ...props }) {
  return <form method="get" {...props} />
}
export function Image({ priority, unoptimized, src, ...props }) {
  if (src === '/brand/hts-commercial-mark.webp') src = '/_hts-qa/brand.webp'
  return <img src={src} {...props} />
}
export function notFound() {
  throw new Error('Página no incluida en la réplica')
}
