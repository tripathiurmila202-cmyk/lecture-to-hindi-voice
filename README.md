# Lecture To Hindi Voice

Build a complete, clean educational web app named "VidyaVani" in Hindi and English with zero coin or credit limits so students can watch any English or Japanese lecture in clear Hindi voice. Include these exact features in one seamless screen: 1) A compact "Supadata API Key" input box with a Save button at the top (stored in localStorage). 2) A "YouTube Lecture Link" box with a single "Translate & Play in Hindi" button: when clicked, it automatically fetches the transcript via GET https://supadata.ai using header 'x-api-key', embeds and auto-plays the muted YouTube Video Player on screen, splits long transcripts into small 500-character chunks so it never times out (no 504 error), translates them sequentially to Hindi, and plays continuous Hindi voice-over synced with the video. 3) Also include tabs for "Paste Lecture Text" and "Live Audio Mic Listen" (continuous mode without repeating partial phrases). 4) Automatically save every translated lecture permanently in a "Saved Lectures" list in localStorage with a "Download Hindi Notes (.txt)" button.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://lecture-to-hindi-voice.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c0a85c08-5803-401b-a615-d03d4d474db6).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
