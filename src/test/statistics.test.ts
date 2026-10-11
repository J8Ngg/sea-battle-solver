import { expect,it } from 'vitest';
import { interval,mean,pairedDifferences,quantile,standardDeviation } from '../../benchmarks/statistics';

it('computes sample spread and interpolated median',()=>{
  expect(mean([2,4,6])).toBe(4);
  expect(standardDeviation([2,4,6])).toBe(2);
  expect(quantile([1,4,2,3],.5)).toBe(2.5);
});
it('pairs by hidden-board seed rather than run ordering',()=>{
  const differences=pairedDifferences([{seed:1,shots:40},{seed:2,shots:50}],[{seed:2,shots:52},{seed:1,shots:42}]);
  expect(differences).toEqual([-2,-2]);
  expect(interval(differences,123)).toEqual([-2,-2]);
  expect(()=>pairedDifferences([{seed:1,shots:1}],[{seed:2,shots:1}])).toThrow(/Missing paired/);
  expect(()=>pairedDifferences([{seed:1,shots:1},{seed:1,shots:2}],[{seed:1,shots:1},{seed:2,shots:1}])).toThrow(/unique/);
});
it('reproduces seeded bootstrap intervals',()=>{
  expect(interval([-1,0,2,4],123)).toEqual(interval([-1,0,2,4],123));
});
