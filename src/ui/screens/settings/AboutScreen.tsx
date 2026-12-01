import { Footnote, SectionTitle, SubScreen } from '../../components/layout';

export function AboutScreen() {
  return (
    <SubScreen title="Privacy and about">
      <SectionTitle>Privacy</SectionTitle>
      <div class="card small">
        <ul class="bullets">
          <li>No account, no sign-in, no ads, no analytics, no trackers.</li>
          <li>Your workouts are stored only on this iPhone, inside this web app's own storage.</li>
          <li>After the first load the app makes no network requests except checking for its own updates from the same site.</li>
          <li>It asks for no permissions: no location, camera, contacts, health data or notifications.</li>
          <li>A strict content security policy blocks code from any other site.</li>
        </ul>
      </div>
      <SectionTitle>How the program works</SectionTitle>
      <div class="card small prose">
        <p>
          Two workouts, A and B, alternate three times a week. Each lift is 5 sets of 5 reps (deadlift 1 set of 5). Finish every
          rep and the weight goes up next time; miss and you repeat it; miss three times in a row and it drops 10% so you can
          build back up.
        </p>
        <p>
          This approach, called linear progression, is the standard for beginners because new lifters can recover from and adapt
          to a little more weight every session for months.
        </p>
      </div>
      <SectionTitle>Health</SectionTitle>
      <div class="card small prose">
        <p>
          Fivefold is a logbook, not medical advice. Check with a doctor before starting if you have an injury or health
          condition, and stop any lift that causes sharp pain.
        </p>
      </div>
      <Footnote class="center">Fivefold · built for personal use</Footnote>
    </SubScreen>
  );
}
