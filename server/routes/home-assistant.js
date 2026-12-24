/* The connection to Home Assistant by way of an MQTT broker (../home-assistant/link.js). */
export async function homeAssistant(app, { link }) {
  app.get('/mqtt', async () => link.forPage());
  app.post('/mqtt', async ({ body }) => link.change(body));
}
