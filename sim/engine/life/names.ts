/** Deutsche Vornamen für neugeborene Kinder (bunt gemischt, wie in heutigen Kitas). */
import type { Ctx } from '../core';
import type { Gender } from '../types';
const GIRLS = 'Emilia Mia Sophia Emma Hannah Lina Mila Ella Leni Clara Lea Marie Anna Luisa Ida Frieda Charlotte Mathilda Nele Johanna Greta Lotte Paula Romy Elif Amira Zoe Maja Thea Rosa Martha Juna Pia Carla Helena Merle Jule Finja Alma Elisa Victoria Antonia Malia Lia Nora Melina Aylin Marlene Tilda Ronja Fiona Leyla Theresa Kira Annika Selma Josephine Edda Hilda Liv Mina Karlotta Nisa Dana Magdalena'.split(' ');
const BOYS = 'Noah Leon Paul Matteo Ben Elias Finn Felix Henry Louis Luca Emil Anton Theo Jonas Jakob Oskar Maximilian Liam Karl Moritz Samuel Leo Milan Julian David Jonathan Levi Linus Mats Kilian Jannis Tim Lasse Hannes Erik Yusuf Emir Carl Rafael Vincent Johann Till Bruno Adrian Simon Konstantin Philipp Nils Malik Benedikt Fritz Arthur Joris Kian Aaron Valentin Ole Kaan Lennard Gustav Mohamed Jaron Hugo'.split(' ');
const ANY = 'Kim Robin Sascha Luca Toni Jona Mika Charlie Noa Finley'.split(' ');
export function firstNameFor(c: Ctx, g: Gender): string {
  const list = g === 'female' ? GIRLS : g === 'male' ? BOYS : ANY;
  const used = new Set(Object.values(c.w.people).map((p) => p.firstName));
  for (let i = 0; i < 12; i++) { const n = c.rng.pick(list); if (!used.has(n)) return n; }
  return `${c.rng.pick(list)}-${c.rng.pick(list)}`;
}
