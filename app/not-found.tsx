import { person } from "@/data/opening";

export default function NotFound() {
  return (
    <main className="missing">
      <h1>{person.name}</h1>
      <p>{person.role}</p>
      <p>
        <a href={`mailto:${person.email}`}>{person.email}</a>
      </p>
      <p>
        <a href="/">Home</a>
      </p>
    </main>
  );
}
