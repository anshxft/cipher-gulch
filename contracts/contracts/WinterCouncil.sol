// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint8, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// Optional, non-economic expedition for a fixed squad. No access to game balances or rewards.
/// Membership and participation are public. Reports are self-reported, not proof of play.
contract WinterCouncil is ZamaEthereumConfig {
    struct Session {
        uint8 size;
        uint8 ballots;
        uint8 reports;
        uint8 decision; // 0 pending, else 1 + map bit + 2 * route bit
        bool published;
        uint8 completed;
        euint8 maps;
        euint8 routes;
        euint8 successes;
        euint8 outcome;
    }
    struct Member {
        bool invited;
        bool voted;
        bool reported;
        euint8 goal;
    }
    mapping(bytes32 => Session) private sessions;
    mapping(bytes32 => mapping(address => Member)) private members;
    event Created(bytes32 indexed id, address[] roster);
    event Decision(bytes32 indexed id, uint8 decision);
    event Summary(bytes32 indexed id, uint8 completed);

    function create(bytes32 id, address[] calldata roster) external {
        Session storage s = sessions[id];
        require(id != 0 && s.size == 0 && roster.length >= 3 && roster.length <= 12, "Invalid squad");
        for (uint256 i; i < roster.length; ++i) {
            Member storage m = members[id][roster[i]];
            require(roster[i] != address(0) && !m.invited, "Invalid member");
            m.invited = true;
        }
        require(members[id][msg.sender].invited, "Host missing");
        s.size = uint8(roster.length);
        emit Created(id, roster);
    }

    function vote(bytes32 id, externalEuint8 map, externalEuint8 route, bytes calldata proof) external {
        Session storage s = sessions[id];
        Member storage m = members[id][msg.sender];
        require(m.invited && !m.voted, "Ineligible");
        m.voted = true;
        euint8 a = FHE.min(FHE.fromExternal(map, proof), 1);
        euint8 b = FHE.min(FHE.fromExternal(route, proof), 1);
        s.maps = s.ballots == 0 ? a : FHE.add(s.maps, a);
        s.routes = s.ballots == 0 ? b : FHE.add(s.routes, b);
        FHE.allowThis(s.maps);
        FHE.allowThis(s.routes);
        // Each player privately learns a personal exploration quota, 1 to 4 districts.
        m.goal = FHE.add(FHE.randEuint8(4), 1);
        FHE.allowThis(m.goal);
        FHE.allow(m.goal, msg.sender);
        if (++s.ballots == s.size) {
            // Strict majority, ties default to snow and west. Never publish vote counts.
            euint8 mapBit = FHE.asEuint8(FHE.gt(s.maps, s.size / 2));
            euint8 routeBit = FHE.asEuint8(FHE.gt(s.routes, s.size / 2));
            s.outcome = FHE.add(mapBit, FHE.mul(routeBit, 2));
            FHE.allowThis(s.outcome);
            FHE.makePubliclyDecryptable(s.outcome);
        }
    }

    function report(bytes32 id, externalEuint8 visited, bytes calldata proof) external {
        Session storage s = sessions[id];
        Member storage m = members[id][msg.sender];
        require(s.decision != 0 && m.voted && !m.reported, "Ineligible");
        m.reported = true;
        euint8 count = FHE.min(FHE.fromExternal(visited, proof), 4);
        euint8 pass = FHE.asEuint8(FHE.ge(count, m.goal));
        s.successes = s.reports == 0 ? pass : FHE.add(s.successes, pass);
        FHE.allowThis(s.successes);
        if (++s.reports == s.size) FHE.makePubliclyDecryptable(s.successes);
    }

    function pending(bytes32 id) public view returns (bytes32) {
        Session storage s = sessions[id];
        require(s.size != 0 && !s.published, "No session");
        if (s.decision == 0) {
            require(s.ballots == s.size, "Waiting for votes");
            return FHE.toBytes32(s.outcome);
        }
        require(s.reports == s.size, "Waiting for reports");
        return FHE.toBytes32(s.successes);
    }

    function publish(bytes32 id, bytes calldata encoded, bytes calldata proof) external {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = pending(id);
        FHE.checkSignatures(handles, encoded, proof);
        uint8 value = abi.decode(encoded, (uint8));
        Session storage s = sessions[id];
        if (s.decision == 0) {
            s.decision = value + 1;
            emit Decision(id, s.decision);
        } else {
            s.completed = value;
            s.published = true;
            emit Summary(id, value);
        }
    }

    function status(
        bytes32 id,
        address who
    )
        external
        view
        returns (
            uint8 size,
            uint8 ballots,
            uint8 reports,
            uint8 decision,
            bool published,
            uint8 completed,
            bool invited,
            bool voted,
            bool reported,
            bytes32 goal
        )
    {
        Session storage s = sessions[id];
        Member storage m = members[id][who];
        return (
            s.size,
            s.ballots,
            s.reports,
            s.decision,
            s.published,
            s.completed,
            m.invited,
            m.voted,
            m.reported,
            FHE.toBytes32(m.goal)
        );
    }
}
