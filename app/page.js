export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <section className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-indigo-600">NEXT.JS STARTER</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">Project is ready</h1>
        <p className="mt-3 leading-7 text-slate-600">
          Next.js, Tailwind CSS, Axios, and Mongoose are configured. Start building your application.
        </p>
      </section>
    </main>
  );
}
