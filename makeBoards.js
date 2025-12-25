import {
	stringToArray, copyArray, replaceChain, normalizeBoard, getBoardDirections
} from 'go/goUtils.js';
// TODO make all the functions here methods of boards

// Make all relevant board states and put them in an object
export function makeBoards(ns) {
	let boards = new BoardsObj(ns);
	return boards;
}

class BoardsObj {
	constructor(ns) {
		this.ns = ns;
		this.board = stringToArray(ns.go.getBoardState());
		this.chains = chainFunction(this.board);
		[
			this.liberties,
			this.chainInfo
		] = libertyFunction(this.chains, true);
		this.validMoves = validMovesFunction(ns, this.board, this.liberties);
		[
			this.territories,
			this.terray,
			this.eyes
		] = findTerritory(this.liberties, this.chains);
		this.wBoard = makeWeightedBoard(this.board, this.validMoves);
		this.gravityBoard = curveSpace(this);
		this.baseGravity = this.addUpGravity(this.gravityBoard);

		this.ownTestLibNum = 0;
		this.oppTestLibNum = 0;
		this.ownTestLibertyBoard = [];
		this.oppTestLibertyBoard = [];
	}

	addUpGravity(board) {
		let total = 0;
		for (let x = 0; x < this.board.length; x++) {
			for (let y = 0; y < this.board.length; y++) {
				if (typeof board[x][y] === 'number') {
				// if (this.validMoves[x][y]) {
					total += board[x][y];
				}
			}
		}
		return total;
	}

	gravityTest() {
		let gBoard = copyArray(this.board);
		for (let x = 0; x < this.board.length; x++) {
			for (let y = 0; y < this.board.length; y++) {
				let board = copyArray(this.board);
				if (this.validMoves[x][y]) {
					board[x][y] = "X";
					let boards = this.createTestBoard(this.ns, board);
					let total = (this.addUpGravity(curveSpace(boards)));
					gBoard[x][y] = total - this.baseGravity;
				}
			}
		}
		return gBoard;
	}

	createTestBoard(ns, board) {
		const chains = chainFunction(board);
		const [liberties, chainInfo] = libertyFunction(chains, true);
		const validMoves = validMovesFunction(ns, board, liberties);
		const wBoard = makeWeightedBoard(board, validMoves);

		return {
			chains,
			liberties,
			chainInfo,
			validMoves,
			wBoard
		};
	}
}

// Takes boardState, returns all chains numbered with negatives for opponent
export function chainFunction(board) {
	// if (!Array.isArray(board)) return;
	let chains = copyArray(board);
	let myChains = 0;
	let oppChains = 0;

	for (let x = 0; x < chains.length; x++) {
		for (let y = 0; y < chains.length; y++) {
			// If you find a piece look around that piece and all connected pieces
			// until all are found. Number owned chains with positive 
			// numbers and enemy with negative numbers.
			if (chains[x][y] == "X") {
				myChains++;
				chains = replaceChain(x, y, chains, "X", myChains);
			}
			if (chains[x][y] == "O") {
				oppChains--;
				chains = replaceChain(x, y, chains, "O", oppChains);
			}
		}
	}
	return chains;
}

class Liberties {
	constructor(chainNumber, x, y) {
		this.chainNumber = chainNumber;
		this.x = x; // The x value in the chain of the first node of chainNumber
		this.y = y;
		this.liberties = []; // Array of all liberties of this chain
		this.chain = []; // Array of all nodes in this chain
	}
	addLiberty(liberty) {
		if (!this.liberties.includes(liberty)) this.liberties.push(liberty);
	}
	addToChain(x, y) {
		if (!this.chain.includes([x, y])) this.chain.push([x, y]);
	}
}

// Input chainFunction, return a board with each chain represented by # of liberties
export function libertyFunction(chains, returnObjects = false) {
	// if (!Array.isArray(chains)) return;
	let liberties = copyArray(chains);
	// Store objects here
	let arrayOfLibertyObjects = []

	for (let x = 0; x < liberties.length; x++) {
		for (let y = 0; y < liberties.length; y++) {
			// loadLibertyArray(x, y, liberties, arrayOfLibertyObjects)
			let num = liberties[x][y];

			if (Number.isInteger(num)) {

				let chainObject = arrayOfLibertyObjects.find(obj => obj.chainNumber === num);
				if (!chainObject) {
					chainObject = new Liberties(num, x, y);
					arrayOfLibertyObjects.push(chainObject);
				}

				chainObject.addToChain(x, y); // Add to chain

				// Check surrounding cells and add liberties if '.' found
				const right = liberties[x + 1]?.[y];
				const left = liberties[x - 1]?.[y];
				const up = liberties[x]?.[y + 1];
				const down = liberties[x]?.[y - 1];

				if (right == "." && x + 1 < liberties.length) {
					chainObject.addLiberty((x + 1) + ", " + y);
				}
				if (left == "." && x - 1 >= 0) {
					chainObject.addLiberty((x - 1) + ", " + y);
				}
				if (up == "." && y + 1 < liberties.length) {
					chainObject.addLiberty(x + ", " + (y + 1));
				}
				if (down == "." && y - 1 >= 0) {
					chainObject.addLiberty(x + ", " + (y - 1));
				}
			}
		}
	}
	arrayOfLibertyObjects.forEach(a => {
		let numLibs = a.liberties.length;
		// If opponent piece turn in negative
		if (a.chainNumber < 0) numLibs *= -1;
		// Section for testing. If 0 liberties and opponents piece turn to open space
		if (numLibs == 0 && a.chainNumber < 0) numLibs = "."; // TODO this only works for testing own plays, need to test for opponent
		// TODO fix this workaround, find actual number of liberties not just adding 1
		if (numLibs == 0 && a.chainNumber > 0) numLibs = 1;
		replaceChain(a.x, a.y, liberties, a.chainNumber, numLibs)
	});
	if (returnObjects) return [liberties, arrayOfLibertyObjects]
	return liberties; // Most of the time just want the board, but optional return more info
}


// Input liberties board. For each spot on the board check to see if it's playable
export function validMovesFunction(ns, board, liberties) {
	// if (!Array.isArray(liberties) || !Array.isArray(board)) return;
	let tfBoard = copyArray(liberties);
	for (let x = 0; x < liberties.length; x++) {
		for (let y = 0; y < liberties.length; y++) {
			if (liberties[x][y] == ".") {
				// let d = getBoardDirections(board);
				let right = liberties[x + 1]?.[y];
				let left = liberties[x - 1]?.[y];
				let up = liberties[x]?.[y + 1];
				let down = liberties[x]?.[y - 1];
				if (
					// Out of bounds || (Opp piece that has more than 1 liberty) || # || own piece with only 1 liberty
					(x - 1 < 0 || (left < 0 && left != -1) || left == "#" || left == 1) &&
					(x + 1 >= board.length || (right < 0 && right != -1) || right == "#" || right == 1) &&
					(y - 1 < 0 || (down < 0 && down != -1) || down == "#" || down == 1) &&
					(y + 1 >= board.length || (up < 0 && up != -1) || up == "#" || up == 1)
				) {
					tfBoard[x][y] = false;
				} else {
					let testBoard = copyArray(board);
					testBoard = chainFunction(testBoard);
					testBoard[x][y] = 10000;
					testBoard = libertyFunction(testBoard);

					normalizeBoard(testBoard);

					for (let i = 0; i < testBoard.length; i++) {
						let catArr = [];
						for (let j = 0; j < testBoard[i].length; j++) {
							catArr += testBoard[i][j];
						}
						testBoard[i] = catArr;
					}
					// TODO: Keep track of history, or load this at beginning if game is continuation
					// then turn into hash for quicker comparison
					let history = ns.go.getMoveHistory();
					let boardExists = history.some(arr => {
						if (arr.length !== testBoard.length) {
							return false;
						}
						for (let i = 0; i < arr.length; i++) {
							if (arr[i] !== testBoard[i]) {
								return false;
							}
						}
						return true;
					});

					if (boardExists) {
						tfBoard[x][y] = false; // False if board state is repeated, superko
					} else {
						tfBoard[x][y] = true; // True if not surrounded and no superko
					}
				}
			} else {
				tfBoard[x][y] = false; // False if not open space "."
			}
		}
	}
	return tfBoard;
}


class Territory {
	constructor(coord) {
		this.chainsFound = [];
		this.territories = [coord];
	}

	// Check direction for "." and add coord arrays if it hasn't been alreadyChecked[]
	loadTerritory(coord, direction, alreadyChecked, findConnectedDots) {
		if (direction == ".") {
			if (!alreadyChecked.has(coord[0] + ", " + coord[1])) {
				alreadyChecked.add(coord[0] + ", " + coord[1]);
				findConnectedDots.push(coord);
				this.territories.push(coord);
			}
		} else if (Number.isInteger(direction)) {
			if (!this.chainsFound.includes(direction)) this.chainsFound.push(direction);
		}
	}
}

class Eye {
	constructor(chainNumber) {
		this.chainNumber = chainNumber;
		this.territories = [];
		this.numberOfEyes = 0;
		this.numberOfOpen = 0;
	}
}

// Returns object with owned and unowned dame and what chains they belong to
export function findTerritory(liberties, chains) {
	let territories = copyArray(liberties); // New board to change
	let terray = []; // Array of territory objects
	let eyes = []; // Array with an object per chain, number of eyes, and each set of territories in an array
	let alreadyChecked = new Set(); // Set to make sure not to iterate over same space on whole board
	const boardLength = liberties.length;
	const c = getBoardDirections(chains);
	for (let x = 0; x < boardLength; x++) {
		for (let y = 0; y < boardLength; y++) {
			const coordStr = x + ", " + y;
			if (alreadyChecked.has(coordStr)) {
				continue;
			}
			if (liberties[x][y] === ".") {
				alreadyChecked.add(coordStr);

				let findConnectedDots = []; // Array to load and pop for flood fill search
				findConnectedDots.push([x, y]);
				let territory = new Territory([x, y]);

				while (findConnectedDots.length > 0) {
					let [currentX, currentY] = findConnectedDots.pop();
					const left = c.left(currentX, currentY);
					const right = c.right(currentX, currentY);
					const up = c.up(currentX, currentY);
					const down = c.down(currentX, currentY);

					territory.loadTerritory([currentX - 1, currentY], left, alreadyChecked, findConnectedDots);
					territory.loadTerritory([currentX + 1, currentY], right, alreadyChecked, findConnectedDots);
					territory.loadTerritory([currentX, currentY + 1], up, alreadyChecked, findConnectedDots);
					territory.loadTerritory([currentX, currentY - 1], down, alreadyChecked, findConnectedDots);

				}
				terray.push(territory);
			}
		}
	}
	terray.forEach(terr => {
		let own = 0, opp = 0;
		for (let i = 0; i < terr.chainsFound.length; i++) {
			if (terr.chainsFound[i] > 0) own++;
			if (terr.chainsFound[i] < 0) opp++;
		}
		let hasAnEye = false; // If true add this to eyes array. Could make a function instead but this is getting messy.
		// If this object only contains own chains
		if (own > 0 && opp == 0) {
			replaceChain(terr.territories[0][0], terr.territories[0][1], territories, ".", "X");
			hasAnEye = true;
			// If this object only contains opp chains
		} else if (opp > 0 && own == 0) {
			replaceChain(terr.territories[0][0], terr.territories[0][1], territories, ".", "O");
			hasAnEye = true;
			// Mixed array gives "?" undecided territory as it touches stones of both type
		} else replaceChain(terr.territories[0][0], terr.territories[0][1], territories, ".", "?")

		if (hasAnEye) {
			terr.chainsFound.forEach(chain => {
				// Add chain if it doesn't exist in eyes
				if (!eyes.some(eye => chain === eye.chainNumber)) eyes.push(new Eye(chain));
				// Go through each eye and push the territory that belongs to that chain while keeping track of # of eyes
				for (let i = 0; i < eyes.length; i++) {
					if (eyes[i].chainNumber === chain) {
						eyes[i].territories.push(terr.territories);
						eyes[i].numberOfEyes++;
					}
				}
			})
		} else {
			terr.chainsFound.forEach(chain => {
				// Add chain if it doesn't exist in eyes
				if (!eyes.some(eye => chain === eye.chainNumber)) eyes.push(new Eye(chain));
				// Go through each eye and push the territory that belongs to that chain while keeping track of # of eyes
				for (let i = 0; i < eyes.length; i++) {
					if (eyes[i].chainNumber === chain) {
						eyes[i].numberOfOpen += terr.territories.length;
					}
				}
			})
		}
	})
	return [territories, terray, eyes];
}

function makeWeightedBoard(board, validMoves) {
	let wBoard = copyArray(board);
	for (let x = 0; x < board.length; x++) {
		for (let y = 0; y < board.length; y++) {
			if (validMoves[x][y] === true) wBoard[x][y] = 0;
		}
	}
	return wBoard;
}

export function testPlay(x, y, board, peiceType = "X") {
	let libertyBoard = copyArray(board);
	let originalBoard = copyArray(board);
	let libNum;
	libertyBoard[x][y] = peiceType;
	libertyBoard = chainFunction(libertyBoard);
	libertyBoard = libertyFunction(libertyBoard);
	let foundCapture = removeCaptured(board, peiceType);
	if (foundCapture === true) {
		originalBoard[x][y] = peiceType;
		originalBoard = chainFunction(libertyBoard);
		originalBoard = libertyFunction(libertyBoard);
		libNum = originalBoard[x][y];
	} else {
		libNum = libertyBoard[x][y];
	}
	return [libNum, libertyBoard];
}

export function removeCaptured(board, peiceType) {
	let foundCapture = false;
	for (let x = 0; x < board.length; x++) {
		for (let y = 0; y < board.length; y++) {
			if (board[x][y] === 0 && board[x][y] != peiceType) {
				foundCapture = true;
				board[x][y] = "."
			}
		}
	}
	if (foundCapture === true) {
		normalizeBoard(board);
		return true;
	}
	return false;
}

const getGravity = (m, d) => {
	return m / (d * d);
}

const normalizeWeight = (x, k = .035) => {
	return 10 * Math.tanh(k * x);
}

// Must take fresh wBoard
function curveSpace(boards) {
	let gravityBoard = copyArray(boards.wBoard)

	for (const chainObj of boards.chainInfo) {
		let thisChainsGravity = copyArray(boards.wBoard); // Keep track of each chain's contribution then add at end

		for (const [centerX, centerY] of chainObj.chain) {
			for (let angle = 0; angle < 6.283; angle += 0.157) {
				let dx = Math.cos(angle), dy = Math.sin(angle); // Change in coordinates
				let x = centerX, y = centerY; // Recenter each new ray
				let xRay = x, yRay = y;
				// let mass = normalizeWeight(chainObj.liberties.length);
				let mass = chainObj.liberties.length;
				if (chainObj.chainNumber < 0) mass *= -1;
				let distance = .73;
				let gravity = getGravity(mass, distance);

				// Continue ray until board edge, "#" or ray runs down
				while (x >= 0 && x <= 12 && y >= 0 && y <= 12 && gravityBoard[x][y] != "#" && Math.round(gravity) != 0) {
					if (boards.validMoves[x][y]) {
						if (chainObj.chainNumber > 0) {
						// 	if (gravity > thisChainsGravity[x][y]) thisChainsGravity[x][y] = Math.round(gravity);
						// } else if (gravity < thisChainsGravity[x][y]) thisChainsGravity[x][y] = Math.round(gravity);
							if (gravity > thisChainsGravity[x][y]) thisChainsGravity[x][y] = gravity;
						} else if (gravity < thisChainsGravity[x][y]) thisChainsGravity[x][y] = gravity;
					}
					// Keep track of actual Ray coords, then round x and y to grid
					xRay += dx;
					yRay += dy;
					x = Math.round(xRay);
					y = Math.round(yRay);
					distance += .4;
					gravity = getGravity(mass, distance);
				}
			}
		}
		for (let x = 0; x < gravityBoard.length; x++) {
			for (let y = 0; y < gravityBoard.length; y++) {
				if (boards.validMoves[x][y]) {
					gravityBoard[x][y] += thisChainsGravity[x][y];
				}
			}
		}
	}
	// for (let x = 0; x < gravityBoard.length; x++) {
	// 	for (let y = 0; y < gravityBoard.length; y++) {
	// 		if (boards.validMoves[x][y]) {
	// 			gravityBoard[x][y] = Math.round(normalizeWeight(gravityBoard[x][y]));
	// 		}
	// 	}
	// }
	return gravityBoard;
}
