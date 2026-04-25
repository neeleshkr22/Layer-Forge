# LayerForge

Create cinematic layered poster edits in seconds.
Upload a photo, type your text, and automatically place that text behind the main subject for a modern depth effect.

## Highlights

- Automatic subject extraction using client-side background removal
- Text-behind-subject compositing workflow
- Drag-and-drop image upload with click-to-browse fallback
- Before and after comparison slider
- Preset style packs:
	- Street
	- Magazine
	- Sports Poster
- Optional mask refinement controls for edge-case images:
	- Alpha threshold
	- Edge grow/shrink
	- Feather smoothing
- One-click PNG export
- Animated, responsive UI powered by GSAP and Tailwind CSS

## Tech Stack

- Next.js 16 (App Router)
- React 19 + TypeScript
- Tailwind CSS 4
- GSAP
- @imgly/background-removal

## Demo Flow

1. Upload or drag-and-drop an image.
2. Enter your text and customize style.
3. Optionally apply a style preset.
4. Generate layered output.
5. Use the compare slider to inspect before and after.
6. Download the final PNG.

## Quick Start

### Prerequisites

- Node.js 20 or later recommended
- npm 10 or later

### Install

~~~bash
npm install
~~~

### Run Development Server

~~~bash
npm run dev
~~~

Open http://localhost:3000 in your browser.

## Build for Production

~~~bash
npm run build
npm start
~~~

## Project Structure

~~~text
src/
	app/
		globals.css          # Global theme, typography, and atmosphere
		layout.tsx           # App shell and metadata
		page.tsx             # Main editor UI and compositing logic
~~~

## Notes on Segmentation

- The first generation may take longer while model assets are downloaded and cached.
- Complex edges such as hair, motion blur, or transparent objects may need manual refinement.
- Use mask refinement controls to recover difficult boundaries.

## Scripts

~~~bash
npm run dev    # Start local dev server
npm run lint   # Run ESLint
npm run build  # Create production build
npm start      # Run production server
~~~

## Roadmap

- Brush-based mask painting (keep/remove)
- Extra poster presets and gradient text effects
- Batch export workflow
- Session history and undo stack

## Contributing

Issues and pull requests are welcome. If you are proposing a feature, include:

- Problem statement
- Expected UX
- Screenshots or mockups when possible

## License

MIT
