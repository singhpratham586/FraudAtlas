import { Link } from "react-router-dom";
export function MethodologyPage() {
  return (
    <article className="analytics">
      <h1>Methodology</h1>
      {[
        [
          "The synthetic population",
          "Five scenarios create labels before any model runs. These include velocity bursts, off-hours transfers, probe and drain pairs, rapid travel and concentrated receipts. Labels and scenario tags never enter training.",
        ],
        [
          "Training and calibration",
          "The generator builds separate populations with reserved seeds. IQR and Isolation Forest fit on 4,000 records. The forest uses the score quantile on another 2,000 to set its anomaly threshold and scale. The dashboard population is independent of both.",
        ],
        [
          "Interquartile range · 25%",
          "An amount above the training third quartile plus 1.5 interquartile ranges triggers the default upper-tail rule. The lab can test other features and multipliers.",
        ],
        [
          "Isolation Forest · 35%",
          "One hundred trees identify unusually short paths using amount, hourly count and spend, amount relative to prior spending, and time since the previous payment. The default calibration tail is 3.5%.",
        ],
        [
          "Time series · 40%",
          "Flags include at least four payments in one hour, an unusually large deviation from prior spending, rapid high-value payments and short intervals between cities. Current spending enters rolling totals but stays out of its own historical baseline.",
        ],
        [
          "Review thresholds",
          "One, two and three flags set minimum scores of 45, 70 and 88. Medium starts at 35, high at 60 and critical at 80. High and critical payments enter your queue. Device and category tags provide context without extra points.",
        ],
        [
          "Interpretation",
          "A risk score ranks cases for review. The demonstration cannot estimate real bank fraud rates, losses or prevention performance. Repeated experiments on this sample are exploratory. Use fresh samples to check sensitivity.",
        ],
      ].map(([title, copy]) => (
        <section className="panel" key={title}>
          <h2>{title}</h2>
          <p>{copy}</p>
        </section>
      ))}
      <Link className="primary" to="/detection-lab">
        Open detection lab →
      </Link>
    </article>
  );
}
