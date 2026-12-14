const HOUR = 3_600_000;

/**
 * A moment as a phone `offset` hours from UTC reads it: the same instant, with the clock's fields of that phone. Tests run
 * in UTC, where a phone in México (UTC-6) and one in Tokyo (UTC+9) would read the same day; this one reads its own.
 */
export function phoneDate(offset: number, millis: number): Date {
  class PhoneDate extends Date {
    private shifted(): Date {
      return new Date(this.getTime() + offset * HOUR);
    }
    override getFullYear(): number {
      return this.shifted().getUTCFullYear();
    }
    override getMonth(): number {
      return this.shifted().getUTCMonth();
    }
    override getDate(): number {
      return this.shifted().getUTCDate();
    }
    override getHours(): number {
      return this.shifted().getUTCHours();
    }
  }
  return new PhoneDate(millis);
}

/** A phone in México City in December: six hours behind UTC. */
export const MEXICO = -6;
/** A phone in Tokyo: nine hours ahead of UTC. */
export const TOKYO = 9;
