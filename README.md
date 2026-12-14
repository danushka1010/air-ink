# Воздушные чернила

Static browser app. Enable the camera explicitly, use pinch or the index-finger gesture,
and write one printed letter at a time. Camera frames stay in the browser. Mouse and
touch draw on the same canvas, and the sample works without the camera.

The hand detector is MediaPipe Tasks Vision with locally bundled runtime and model.
Stroke scoring and the small optional dictionaries run locally. The app has no backend,
camera upload, analytics, microphones, external font calls, or persistent user data.
Camera use requires HTTPS or localhost. Serve `dist` as static assets.
