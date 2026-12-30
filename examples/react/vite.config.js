import { defineConfig } from 'vite';

export default defineConfig({
  // Only because this example takes the package from the folder above, which has its own React.
  resolve: { dedupe: ['react', 'react-dom'] },
});
