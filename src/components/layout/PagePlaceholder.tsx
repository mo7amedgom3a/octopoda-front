export function PagePlaceholder({ title, description }: { title: string; description?: string }) {
  return (
    <section className="p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
    </section>
  )
}
