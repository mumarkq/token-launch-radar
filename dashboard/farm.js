// Launch Radar's farm plans: the same derivation as lib/model.ts, in the page's own words.
// Six steps, each an action with a cost and a time, derived from the protocol's own record
// (category, chains, TVL, age), never from a hand-written list of names; the board's farm_steps
// are built by the same rules, so the detail view shows what board.json holds.
// step: text + " Cost: " + cost + ". Time: " + time + "."
// capital: TVL >= $5B -> $250, >= $1B -> $150, >= $100M -> $100, else $50.
// hold: age < 180 days -> 60 days, < 365 -> 45, else 30 (unknown age -> 30).
// gas: the first chain sets it (Ethereum $12, Solana $0.05, Monad $0.10, ...).

(function () {
  'use strict';

  /** A step as one string: its action, then its cost and time. */
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + ' Hold the position and check the protocol\'s own page.';
    return s;
  }

  /** The first chain a protocol names, or a neutral phrase. */
  function chainOf(row) {
    return row.chains && row.chains.length > 0 ? row.chains[0] : 'its main chain';
  }

  /** What one transaction costs on a chain, in dollars: the chain sets the gas, not the protocol. */
  function gasOn(chain) {
    var c = String(chain).toLowerCase();
    if (c === 'ethereum') return 12;
    if (c === 'solana') return 0.05;
    if (c === 'tron') return 2;
    if (c === 'binance' || c === 'bnb chain') return 0.3;
    if (c === 'polygon') return 0.5;
    if (c === 'avalanche') return 0.5;
    if (c === 'stellar') return 0.01;
    if (c === 'bittensor') return 0.2;
    if (c === 'hyperliquid l1') return 0.1;
    if (c === 'monad') return 0.1;
    return 1;
  }

  /** How much capital one farm position needs, from the protocol's own TVL. */
  function capitalFor(row) {
    if (row.tvl >= 5000000000) return 250;
    if (row.tvl >= 1000000000) return 150;
    if (row.tvl >= 100000000) return 100;
    return 50;
  }

  /** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  /** The category's core action, in the words a farmer can follow. */
  function actionFor(row, capital, chain) {
    var c = (row.category || '').toLowerCase();
    var name = row.name;
    if (c.indexOf('lend') !== -1 || c.indexOf('cdp') !== -1 || c.indexOf('collateral') !== -1) {
      return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ', then borrow $20 of USDC against it so both sides of the position are active.';
    }
    if (c.indexOf('dex') !== -1 || c.indexOf('leveraged farm') !== -1) {
      return 'Provide $' + capital + ' of liquidity to ' + name + '\'s main pool on ' + chain + ', then swap $10 through the pool so the position shows trading volume.';
    }
    if (c.indexOf('yield aggregator') !== -1 || c.indexOf('yield') !== -1) {
      return 'Deposit $' + capital + ' of USDC into ' + name + '\'s main vault on ' + chain + ' and keep the vault shares.';
    }
    if (c.indexOf('bridge') !== -1) {
      return 'Bridge $' + capital + ' of USDC into ' + chain + ' through ' + name + ', then use the bridged funds once inside its app.';
    }
    if (c.indexOf('liquid staking') !== -1 || c.indexOf('restak') !== -1 || c.indexOf('staking') !== -1) {
      return 'Stake $' + capital + ' of the chain\'s staking asset through ' + name + ' on ' + chain + ' and keep the receipt token.';
    }
    if (c.indexOf('perpetual') !== -1 || c.indexOf('derivative') !== -1 || c.indexOf('options') !== -1) {
      return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position, then close it the same week.';
    }
    if (c.indexOf('prediction') !== -1) {
      return 'Fund $' + capital + ' on ' + name + ' and place one small position in an active market.';
    }
    if (c.indexOf('curator') !== -1 || c.indexOf('allocator') !== -1 || c.indexOf('risk') !== -1) {
      return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ', then delegate the vault\'s voting power to an active delegate.';
    }
    if (c.indexOf('rwa') !== -1) {
      return 'Mint $' + capital + ' of ' + name + '\'s yield-bearing asset on ' + chain + ' and hold it in the farming wallet.';
    }
    if (c.indexOf('stable') !== -1) {
      return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it.';
    }
    if (c.indexOf('insurance') !== -1) {
      return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    }
    if (c.indexOf('payment') !== -1) {
      return 'Send one $' + capital + ' payment through ' + name + ' on ' + chain + ' and keep the receipt.';
    }
    if (c.indexOf('index') !== -1) {
      return 'Buy $' + capital + ' of ' + name + '\'s index token on ' + chain + ' and hold it.';
    }
    if (c.indexOf('launchpad') !== -1) {
      return 'Join ' + name + '\'s next allocation on ' + chain + ' with $' + capital + ' and complete its entry steps.';
    }
    if (c.indexOf('governance') !== -1) {
      return 'Delegate $' + capital + ' of voting power on ' + name + ' and cast one vote in its current proposal.';
    }
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }

  /** The category's weekly action: one qualifying touch a week, different from the setup. */
  function weeklyFor(row, chain) {
    var c = (row.category || '').toLowerCase();
    if (c.indexOf('lend') !== -1 || c.indexOf('cdp') !== -1 || c.indexOf('collateral') !== -1) return 'Adjust the borrow by $5, or add $5 of supply, so the position moves every week.';
    if (c.indexOf('dex') !== -1 || c.indexOf('leveraged farm') !== -1) return 'Swap $5 through the pool, or add $5 of liquidity, so the position shows weekly volume.';
    if (c.indexOf('yield') !== -1) return 'Harvest or compound the vault rewards, even a small amount, so the vault sees weekly activity.';
    if (c.indexOf('bridge') !== -1) return 'Bridge $5 back or forth through the protocol so the bridge sees weekly use.';
    if (c.indexOf('staking') !== -1 || c.indexOf('restak') !== -1) return 'Restake the staking rewards, even a small amount, so the stake compounds weekly.';
    if (c.indexOf('perpetual') !== -1 || c.indexOf('derivative') !== -1 || c.indexOf('options') !== -1) return 'Place one small trade a week and close it, so the account shows weekly trading.';
    if (c.indexOf('prediction') !== -1) return 'Place one small position a week in an open market.';
    if (c.indexOf('curator') !== -1 || c.indexOf('allocator') !== -1 || c.indexOf('risk') !== -1) return 'Vote in one governance proposal a week, or move $5 between vaults.';
    if (c.indexOf('rwa') !== -1) return 'Claim the yield once a week, even a small amount, so the holding shows weekly activity.';
    if (c.indexOf('stable') !== -1) return 'Use $5 of the stable asset in the protocol once a week.';
    if (c.indexOf('insurance') !== -1) return 'Check the policy once a week and renew it before it lapses.';
    if (c.indexOf('payment') !== -1) return 'Send one small payment a week through the protocol.';
    if (c.indexOf('governance') !== -1) return 'Vote in one proposal a week.';
    return 'Make one qualifying action each week on ' + chain + ', such as a deposit, a swap or a vote.';
  }

  /** A protocol's farm plan: six steps, each an action with a cost and a time. */
  function stepsFor(row) {
    var chain = chainOf(row);
    var capital = capitalFor(row);
    var hold = holdDaysFor(row.age);
    var gas = gasOn(chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'no fee to set up', time: '5 minutes' },
      { text: actionFor(row, capital, chain), cost: '$' + capital + ' of capital and about $' + gas + ' of gas', time: '15 minutes to set up' },
      { text: weeklyFor(row, chain), cost: 'about $' + gas + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: 'Open ' + row.name + '\'s own points or rewards page once a month, check whether the wallet qualifies, and claim only from the link the protocol itself publishes.', cost: 'no fee to check, and never pay to claim', time: '10 minutes a month' },
      { text: 'Write the wallet, the dates and every transaction hash in a farm log, and plan the unwind before the position grows.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  window.FarmPlan = { stepsFor: stepsFor };
})();
