import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as Slider from '@radix-ui/react-slider';

function PriceRange() {
  const [values, setValues] = useState([20, 80]);

  return (
    <main>
      <h1>Price range</h1>
      <p>Press Tab twice to reach Maximum, then press Home. Watch which value changes.</p>
      <Slider.Root className="slider" value={values} onValueChange={setValues} min={0} max={100}>
        <Slider.Track className="track"><Slider.Range className="range" /></Slider.Track>
        <Slider.Thumb className="thumb" aria-label="Minimum" />
        <Slider.Thumb className="thumb" aria-label="Maximum" />
      </Slider.Root>
      <output>Minimum {values[0]} · Maximum {values[1]}</output>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<PriceRange />);
