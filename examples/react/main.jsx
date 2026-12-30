import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { looks } from 'text-worlds';
import { TextWorld } from 'text-worlds/react';

function Greeting() {
  const [look, setLook] = useState('sea');
  const world = useRef(null);
  return (
    <main>
      <TextWorld as="h1" look={look} ref={world} style={{ height: '80vh', margin: 0 }}>
        Hello
      </TextWorld>
      <p style={{ padding: '0 1rem' }}>
        <select value={look} onChange={(event) => setLook(event.target.value)} aria-label="Look">
          {looks.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>{' '}
        <button onClick={() => world.current.tap()}>Tap it</button>{' '}
        <button onClick={() => world.current.replay()}>Again</button>
      </p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<Greeting />);
